import {
  ConstellationType,
  GnssDataOrigin,
  GnssSatelliteSignal,
  NavicTelemetrySnapshot,
} from '../types/disaster';

export const MAX_NMEA_PAYLOAD_BYTES = 512 * 1024; // 512 KB
export const MAX_NMEA_LINES = 500;

export interface NmeaParseResult {
  valid: boolean;
  error?: string;
  snapshot?: NavicTelemetrySnapshot;
  warnings: string[];
}

export function computeNmeaChecksum(body: string): string {
  let xor = 0;
  for (let i = 0; i < body.length; i++) {
    xor ^= body.charCodeAt(i);
  }
  return xor.toString(16).toUpperCase().padStart(2, '0');
}

export function verifyNmeaChecksum(sentence: string): boolean {
  const trimmed = sentence.trim();
  if (!trimmed.startsWith('$')) return false;
  const starIdx = trimmed.indexOf('*');
  if (starIdx === -1 || starIdx + 3 > trimmed.length) return false;
  const body = trimmed.slice(1, starIdx);
  const expected = trimmed.slice(starIdx + 1, starIdx + 3).toUpperCase();
  if (!/^[0-9A-F]{2}$/.test(expected)) return false;
  return computeNmeaChecksum(body) === expected;
}

export function parseNmeaCoordinate(
  rawValue: string,
  hemisphere: string,
  isLongitude: boolean
): number | null {
  if (!rawValue || !hemisphere) return null;
  const degDigits = isLongitude ? 3 : 2;
  if (rawValue.length < degDigits + 2) return null;

  const degPart = Number.parseInt(rawValue.slice(0, degDigits), 10);
  const minPart = Number.parseFloat(rawValue.slice(degDigits));
  if (!Number.isFinite(degPart) || !Number.isFinite(minPart) || minPart < 0 || minPart >= 60) {
    return null;
  }

  let decimal = degPart + minPart / 60;
  const hemi = hemisphere.trim().toUpperCase();
  if (hemi === 'S' || hemi === 'W') {
    decimal = -decimal;
  } else if (hemi !== 'N' && hemi !== 'E') {
    return null;
  }

  if (!isLongitude && (decimal < -90 || decimal > 90)) return null;
  if (isLongitude && (decimal < -180 || decimal > 180)) return null;

  return Number(decimal.toFixed(6));
}

function parseOptionalNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  const val = Number.parseFloat(raw.trim());
  return Number.isFinite(val) ? val : null;
}

function parseNmeaUtcTimestamp(hhmmss?: string, ddmmyy?: string): string | null {
  if (!hhmmss || hhmmss.length < 6) return null;
  const hh = Number.parseInt(hhmmss.slice(0, 2), 10);
  const mm = Number.parseInt(hhmmss.slice(2, 4), 10);
  const ss = Number.parseInt(hhmmss.slice(4, 6), 10);
  if (hh > 23 || mm > 59 || ss > 60) return null;

  if (ddmmyy && ddmmyy.length === 6) {
    const day = Number.parseInt(ddmmyy.slice(0, 2), 10);
    const month = Number.parseInt(ddmmyy.slice(2, 4), 10);
    const year = 2000 + Number.parseInt(ddmmyy.slice(4, 6), 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const iso = new Date(Date.UTC(year, month - 1, day, hh, mm, ss));
      if (!Number.isNaN(iso.getTime())) {
        return iso.toISOString();
      }
    }
  }

  // Fallback to current UTC date if only GGA time is provided
  const now = new Date();
  const iso = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), hh, mm, ss)
  );
  return Number.isNaN(iso.getTime()) ? null : iso.toISOString();
}

function constellationFromTalker(
  talker: string,
  systemId?: string
): GnssSatelliteSignal['constellation'] {
  if (talker === 'GI' || systemId === '6') return 'NavIC';
  if (talker === 'GP' || systemId === '1') return 'GPS';
  if (talker === 'GL' || systemId === '2') return 'GLONASS';
  if (talker === 'GA' || systemId === '3') return 'Galileo';
  if (talker === 'SB') return 'SBAS';
  return 'Unknown';
}

function mapFixQuality(code: number | null): NavicTelemetrySnapshot['fixQuality'] {
  switch (code) {
    case 0:
      return 'Invalid';
    case 1:
      return 'Standard GNSS';
    case 2:
      return 'DGPS';
    case 4:
      return 'RTK Fixed';
    case 5:
      return 'RTK Float';
    default:
      return 'Unavailable';
  }
}

export function parseNmeaSentences(
  rawText: string,
  options: {
    dataOrigin: GnssDataOrigin;
    sourceLabel: string;
    connectionStatus?: NavicTelemetrySnapshot['connectionStatus'];
  }
): NmeaParseResult {
  if (!rawText || typeof rawText !== 'string') {
    return { valid: false, error: 'NMEA payload is empty.', warnings: [] };
  }
  if (rawText.length > MAX_NMEA_PAYLOAD_BYTES) {
    return {
      valid: false,
      error: 'NMEA payload exceeds the 512 KB size limit.',
      warnings: [],
    };
  }

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  if (lines.length === 0) {
    return { valid: false, error: 'No NMEA 0183 sentences found in payload.', warnings: [] };
  }
  if (lines.length > MAX_NMEA_LINES) {
    return {
      valid: false,
      error: `NMEA payload exceeds ${MAX_NMEA_LINES} lines per submission.`,
      warnings: [],
    };
  }

  const warnings: string[] = [];
  const talkerSet = new Set<string>();
  const constellationSet = new Set<ConstellationType>();
  const activePrns = new Set<string>();
  const satMap = new Map<string, GnssSatelliteSignal>();

  let latitude: number | null = null;
  let longitude: number | null = null;
  let altitudeMeters: number | null = null;
  let timeToken: string | undefined;
  let dateToken: string | undefined;
  let fixQuality: NavicTelemetrySnapshot['fixQuality'] = 'Unavailable';
  let fixMode: NavicTelemetrySnapshot['fixMode'] = 'Unavailable';
  let satellitesInUse: number | null = null;
  let satellitesInView: number | null = null;
  let hdop: number | null = null;
  let pdop: number | null = null;
  let vdop: number | null = null;
  let horizontalAccuracyMeters: number | null = null;
  let accuracySource: NavicTelemetrySnapshot['accuracySource'] = 'Unavailable';
  let speedKnots: number | null = null;
  let courseDeg: number | null = null;
  let validChecksumCount = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.startsWith('$')) {
      warnings.push(`Line ${i + 1}: Ignored non-NMEA line.`);
      continue;
    }

    if (!verifyNmeaChecksum(line)) {
      warnings.push(`Line ${i + 1}: Invalid or missing NMEA checksum.`);
      continue;
    }

    validChecksumCount++;
    const starIdx = line.indexOf('*');
    const body = line.slice(1, starIdx);
    const fields = body.split(',');
    const address = fields[0] ?? '';
    if (address.length < 5) continue;

    const talker = address.slice(0, 2).toUpperCase();
    const sentenceType = address.slice(2, 5).toUpperCase();
    talkerSet.add(talker);

    if (talker === 'GI') constellationSet.add('NavIC (IRNSS)');
    else if (talker === 'GP') constellationSet.add('GPS');
    else if (talker === 'GL') constellationSet.add('GLONASS');
    else if (talker === 'GA') constellationSet.add('Galileo');

    if (sentenceType === 'GGA') {
      timeToken = fields[1] || timeToken;
      const lat = parseNmeaCoordinate(fields[2] ?? '', fields[3] ?? '', false);
      const lng = parseNmeaCoordinate(fields[4] ?? '', fields[5] ?? '', true);
      if (lat !== null && lng !== null) {
        latitude = lat;
        longitude = lng;
      }
      const q = parseOptionalNumber(fields[6]);
      if (q !== null) fixQuality = mapFixQuality(q);
      const satCount = parseOptionalNumber(fields[7]);
      if (satCount !== null) satellitesInUse = Math.round(satCount);
      const ggaHdop = parseOptionalNumber(fields[8]);
      if (ggaHdop !== null) hdop = ggaHdop;
      const alt = parseOptionalNumber(fields[9]);
      if (alt !== null) altitudeMeters = alt;
    } else if (sentenceType === 'RMC') {
      timeToken = fields[1] || timeToken;
      const status = (fields[2] ?? '').toUpperCase();
      if (status === 'A') {
        const lat = parseNmeaCoordinate(fields[3] ?? '', fields[4] ?? '', false);
        const lng = parseNmeaCoordinate(fields[5] ?? '', fields[6] ?? '', true);
        if (lat !== null && lng !== null) {
          latitude = lat;
          longitude = lng;
        }
        if (fixQuality === 'Unavailable') fixQuality = 'Standard GNSS';
      } else if (status === 'V' && fixQuality === 'Unavailable') {
        fixQuality = 'Invalid';
      }
      speedKnots = parseOptionalNumber(fields[7]) ?? speedKnots;
      courseDeg = parseOptionalNumber(fields[8]) ?? courseDeg;
      if (fields[9] && fields[9].length === 6) dateToken = fields[9];
    } else if (sentenceType === 'GSA') {
      const modeCode = parseOptionalNumber(fields[2]);
      if (modeCode === 1) fixMode = 'No Fix';
      else if (modeCode === 2) fixMode = '2D';
      else if (modeCode === 3) fixMode = '3D';

      for (let p = 3; p <= 14; p++) {
        const prn = fields[p]?.trim();
        if (prn) activePrns.add(prn);
      }

      pdop = parseOptionalNumber(fields[15]) ?? pdop;
      hdop = parseOptionalNumber(fields[16]) ?? hdop;
      vdop = parseOptionalNumber(fields[17]) ?? vdop;

      const nmea411SysId = fields[18]?.trim();
      if (nmea411SysId === '6') {
        constellationSet.add('NavIC (IRNSS)');
      }
    } else if (sentenceType === 'GSV') {
      const totalInView = parseOptionalNumber(fields[3]);
      if (totalInView !== null && talker === 'GI') {
        satellitesInView = Math.round(totalInView);
      } else if (totalInView !== null && satellitesInView === null) {
        satellitesInView = Math.round(totalInView);
      }

      // Check optional trailing NMEA 4.11 signal ID if field count matches 4 + 4*N + 1
      const satFieldCount = fields.length - 4;
      const hasSignalId = satFieldCount % 4 === 1;
      const groupEnd = hasSignalId ? fields.length - 1 : fields.length;
      const satConstellation = constellationFromTalker(talker);

      for (let s = 4; s + 3 < groupEnd; s += 4) {
        const prn = fields[s]?.trim();
        if (!prn) continue;
        const elev = parseOptionalNumber(fields[s + 1]);
        const az = parseOptionalNumber(fields[s + 2]);
        const snr = parseOptionalNumber(fields[s + 3]);

        const key = `${satConstellation}-${prn}`;
        satMap.set(key, {
          prn,
          constellation: satConstellation,
          elevationDeg: elev,
          azimuthDeg: az,
          snrDbHz: snr,
          inUse: activePrns.has(prn),
        });
      }
    } else if (sentenceType === 'GST') {
      // NMEA GST: $--GST,UTC,rms,majStd,minStd,orient,latStd,lngStd,altStd*cs
      const latStd = parseOptionalNumber(fields[6]);
      const lngStd = parseOptionalNumber(fields[7]);
      const rmsStd = parseOptionalNumber(fields[2]);
      if (latStd !== null && lngStd !== null) {
        horizontalAccuracyMeters = Number(Math.hypot(latStd, lngStd).toFixed(2));
        accuracySource = 'Receiver GST Error Estimate';
      } else if (rmsStd !== null) {
        horizontalAccuracyMeters = Number(rmsStd.toFixed(2));
        accuracySource = 'Receiver GST Error Estimate';
      }
    }
  }

  if (validChecksumCount === 0) {
    return {
      valid: false,
      error: 'No valid NMEA 0183 sentences with passing checksums were found.',
      warnings,
    };
  }

  const satellites = Array.from(satMap.values()).map((sat) => ({
    ...sat,
    inUse: sat.inUse || activePrns.has(sat.prn),
  }));

  if (talkerSet.has('GN') && constellationSet.has('NavIC (IRNSS)')) {
    constellationSet.add('Multi-Constellation (NavIC + GNSS)');
  } else if (talkerSet.has('GN') && constellationSet.size === 0) {
    constellationSet.add('Multi-Constellation (NavIC + GNSS)');
  }

  if (constellationSet.size > 1 && constellationSet.has('NavIC (IRNSS)')) {
    constellationSet.add('Multi-Constellation (NavIC + GNSS)');
  }

  const hasNavic =
    constellationSet.has('NavIC (IRNSS)') || talkerSet.has('GI');
  const hasOther =
    constellationSet.has('GPS') ||
    constellationSet.has('GLONASS') ||
    constellationSet.has('Galileo') ||
    talkerSet.has('GN');

  const systemName: NavicTelemetrySnapshot['systemName'] =
    hasNavic && hasOther
      ? 'NavIC + Multi-Constellation GNSS'
      : hasNavic
        ? 'NavIC'
        : talkerSet.has('GN')
          ? 'NavIC + Multi-Constellation GNSS'
          : 'Standard GNSS';

  const connectionStatus =
    options.connectionStatus ??
    (options.dataOrigin === 'Live Receiver Telemetry'
      ? 'Connected'
      : options.dataOrigin === 'Uploaded NMEA Record'
        ? 'Uploaded Record'
        : 'Demonstration Mode');

  return {
    valid: true,
    warnings,
    snapshot: {
      id: `navic-${Date.now().toString(36)}`,
      systemName,
      connectionStatus,
      dataOrigin: options.dataOrigin,
      constellations:
        constellationSet.size > 0 ? Array.from(constellationSet) : ['Unavailable'],
      talkerIds: Array.from(talkerSet),
      latitude,
      longitude,
      altitudeMeters,
      timestampUtc: parseNmeaUtcTimestamp(timeToken, dateToken),
      fixQuality,
      fixMode,
      satellitesInUse: satellitesInUse ?? (activePrns.size > 0 ? activePrns.size : null),
      satellitesInView: satellitesInView ?? (satellites.length > 0 ? satellites.length : null),
      hdop,
      pdop,
      vdop,
      horizontalAccuracyMeters,
      accuracySource,
      speedKnots,
      courseDeg,
      satellites,
      rawSentenceCount: lines.length,
      validChecksumCount,
      sourceLabel: options.sourceLabel,
    },
  };
}
