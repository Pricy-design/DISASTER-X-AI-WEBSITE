import {
  Compass,
  FileCode2,
  MapPin,
  Radio,
  RefreshCw,
  Satellite,
  Target,
  Upload,
  Video,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { NAVIC_DEMO_PRESETS, NavicDemoPreset } from '../data/navicSamples';
import { createNavicDemoMission } from '../services/inferenceAdapter';
import {
  GroundControlPoint,
  MissionAssessment,
  NavicTelemetrySnapshot,
} from '../types/disaster';
import { computeGeoreferencingAccuracy } from '../utils/analytics';
import { MAX_NMEA_PAYLOAD_BYTES, parseNmeaSentences } from '../utils/nmeaParser';
import { sanitizeInputText, validateCoordinates } from '../utils/validation';

interface NavicBackendStatus {
  systemName: string;
  receiverConnected: boolean;
  bridgeConfigured: boolean;
  connectionLabel: string;
  supportedConstellations: string[];
  supportedSentences: string[];
  lastIngestedAt: string | null;
  latestFix: NavicTelemetrySnapshot | null;
}

interface NavicNavigationModuleProps {
  activeNavicSnapshot: NavicTelemetrySnapshot | null;
  onSelectNavicSnapshot: (snapshot: NavicTelemetrySnapshot | null) => void;
  gcpList: GroundControlPoint[];
  onAddGcp: (gcp: GroundControlPoint) => void;
  onAddMissionAndOpenMap: (mission: MissionAssessment, gcp?: GroundControlPoint) => void;
  onApplyToMediaAnalysis: () => void;
}

function formatIstTimestamp(utcIso: string | null): string {
  if (!utcIso) return 'Unavailable';
  const date = new Date(utcIso);
  if (Number.isNaN(date.getTime())) return 'Unavailable';
  try {
    return `${date.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour12: false,
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })} IST`;
  } catch {
    return utcIso;
  }
}

export function NavicNavigationModule({
  activeNavicSnapshot,
  onSelectNavicSnapshot,
  gcpList,
  onAddGcp,
  onAddMissionAndOpenMap,
  onApplyToMediaAnalysis,
}: NavicNavigationModuleProps) {
  const [backendStatus, setBackendStatus] = useState<NavicBackendStatus>({
    systemName: 'NavIC',
    receiverConnected: false,
    bridgeConfigured: false,
    connectionLabel: 'Checking backend receiver interface...',
    supportedConstellations: ['NavIC (IRNSS L5/S)', 'GPS', 'GLONASS', 'Galileo'],
    supportedSentences: ['GGA', 'RMC', 'GSA', 'GSV', 'GST'],
    lastIngestedAt: null,
    latestFix: null,
  });
  const [isPolling, setIsPolling] = useState(false);
  const [nmeaInput, setNmeaInput] = useState('');
  const [nmeaError, setNmeaError] = useState<string | null>(null);
  const [nmeaWarnings, setNmeaWarnings] = useState<string[]>([]);
  const [activeDemoPreset, setActiveDemoPreset] = useState<NavicDemoPreset | null>(null);

  // Accuracy check against current NavIC coordinates
  const [refLabel, setRefLabel] = useState('NavIC Survey Benchmark');
  const [refLat, setRefLat] = useState('');
  const [refLng, setRefLng] = useState('');
  const [accuracyFormError, setAccuracyFormError] = useState<string | null>(null);

  const fetchBackendStatus = useCallback(async () => {
    setIsPolling(true);
    try {
      const res = await fetch('/api/v1/navic/status');
      if (!res.ok) throw new Error('Status check failed');
      const data = (await res.json()) as NavicBackendStatus;
      setBackendStatus(data);
      if (data.receiverConnected && data.latestFix) {
        onSelectNavicSnapshot(data.latestFix);
        setActiveDemoPreset(null);
      }
    } catch {
      setBackendStatus((prev) => ({
        ...prev,
        receiverConnected: false,
        connectionLabel: 'Disconnected (Backend receiver interface unreachable)',
      }));
    } finally {
      setIsPolling(false);
    }
  }, [onSelectNavicSnapshot]);

  useEffect(() => {
    void fetchBackendStatus();
  }, [fetchBackendStatus]);

  useEffect(() => {
    if (activeNavicSnapshot?.latitude != null && activeNavicSnapshot?.longitude != null) {
      setRefLat(activeNavicSnapshot.latitude.toFixed(5));
      setRefLng(activeNavicSnapshot.longitude.toFixed(5));
    }
  }, [activeNavicSnapshot?.id, activeNavicSnapshot?.latitude, activeNavicSnapshot?.longitude]);

  const handleLoadNmeaText = async (
    rawText: string,
    origin: 'Uploaded NMEA Record' | 'Demonstration Data',
    label: string,
    demoPreset: NavicDemoPreset | null = null
  ) => {
    setNmeaError(null);
    setNmeaWarnings([]);

    if (origin === 'Uploaded NMEA Record') {
      try {
        const res = await fetch('/api/v1/navic/ingest', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nmea: rawText,
            mode: 'uploaded-record',
            sourceLabel: label,
          }),
        });
        const payload = (await res.json()) as {
          accepted?: boolean;
          error?: string;
          warnings?: string[];
          snapshot?: NavicTelemetrySnapshot;
        };
        if (res.ok && payload.accepted && payload.snapshot) {
          onSelectNavicSnapshot(payload.snapshot);
          setNmeaWarnings(payload.warnings ?? []);
          setActiveDemoPreset(null);
          return;
        }
        if (!res.ok) {
          setNmeaError(payload.error ?? 'Invalid NMEA 0183 sentences.');
          setNmeaWarnings(payload.warnings ?? []);
          return;
        }
      } catch {
        // Fallback to identical pure client parser when running in offline/unit test environment
      }
    }

    const parsed = parseNmeaSentences(rawText, {
      dataOrigin: origin,
      sourceLabel: label,
      connectionStatus:
        origin === 'Demonstration Data' ? 'Demonstration Mode' : 'Uploaded Record',
    });

    if (!parsed.valid || !parsed.snapshot) {
      setNmeaError(parsed.error ?? 'Failed to validate NMEA 0183 payload.');
      setNmeaWarnings(parsed.warnings);
      return;
    }

    setNmeaWarnings(parsed.warnings);
    setActiveDemoPreset(demoPreset);
    onSelectNavicSnapshot(parsed.snapshot);
  };

  const handleNmeaFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNmeaError(null);

    if (file.size <= 0) {
      setNmeaError('Selected NMEA file is empty (0 bytes).');
      return;
    }
    if (file.size > MAX_NMEA_PAYLOAD_BYTES) {
      setNmeaError('NMEA log exceeds the 512 KB upload limit.');
      return;
    }
    const extOk = /\.(nmea|txt|log)$/i.test(file.name);
    if (!extOk) {
      setNmeaError('Unsupported file format. Upload a .nmea, .txt, or .log NMEA 0183 file.');
      return;
    }

    const text = await file.text();
    setNmeaInput(text);
    const cleanName = sanitizeInputText(file.name, 80) || 'Uploaded NMEA File';
    await handleLoadNmeaText(text, 'Uploaded NMEA Record', cleanName, null);
  };

  const navicMissionId = activeDemoPreset
    ? `msn-${activeDemoPreset.id}`
    : activeNavicSnapshot?.id ?? 'navic-active';

  const scopedGcps = useMemo(
    () => gcpList.filter((g) => g.missionId === navicMissionId),
    [gcpList, navicMissionId]
  );

  const accuracyReport = useMemo(
    () => computeGeoreferencingAccuracy(scopedGcps, 10),
    [scopedGcps]
  );

  const handleMeasureNavicError = (e: FormEvent) => {
    e.preventDefault();
    setAccuracyFormError(null);

    if (!activeNavicSnapshot || activeNavicSnapshot.latitude == null || activeNavicSnapshot.longitude == null) {
      setAccuracyFormError('Load or ingest a valid NavIC / NMEA position fix before comparing.');
      return;
    }

    const check = validateCoordinates(refLat, refLng);
    if (!check.valid || check.lat === undefined || check.lng === undefined) {
      setAccuracyFormError(check.error ?? 'Invalid reference coordinates.');
      return;
    }

    const label = sanitizeInputText(refLabel, 60) || 'NavIC Reference Point';
    onAddGcp({
      id: `gcp-navic-${Date.now().toString(36)}`,
      missionId: navicMissionId,
      label,
      observedLat: activeNavicSnapshot.latitude,
      observedLng: activeNavicSnapshot.longitude,
      referenceLat: check.lat,
      referenceLng: check.lng,
      referenceSource: 'Operator Reference Entry',
    });
  };

  const handleDeployIndiaSurveyToMap = () => {
    if (!activeNavicSnapshot || !activeDemoPreset) return;
    const mission = createNavicDemoMission(activeDemoPreset, activeNavicSnapshot);
    const gcp: GroundControlPoint = {
      id: `gcp-${activeDemoPreset.id}`,
      missionId: mission.id,
      ...activeDemoPreset.referenceGcp,
      observedLat: activeNavicSnapshot.latitude ?? activeDemoPreset.referenceGcp.observedLat,
      observedLng: activeNavicSnapshot.longitude ?? activeDemoPreset.referenceGcp.observedLng,
    };
    onAddMissionAndOpenMap(mission, gcp);
  };

  const snap = activeNavicSnapshot;
  const hasMeasurements = accuracyReport.pointCount > 0;
  const targetAchieved =
    hasMeasurements &&
    accuracyReport.maeMeters !== null &&
    accuracyReport.maeMeters <= 10;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs text-yellow-400">
            Navigation with Indian Constellation (IRNSS) · Multi-Constellation GNSS
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
            NavIC Georeferencing &amp; Receiver Telemetry
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={isPolling}
            onClick={() => void fetchBackendStatus()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-100 border border-slate-700 bg-[#0F172A] rounded-md hover:border-yellow-400/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-yellow-400 ${isPolling ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Check Receiver Bridge</span>
          </button>

          {snap && snap.latitude !== null && snap.longitude !== null && (
            <button
              type="button"
              onClick={onApplyToMediaAnalysis}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-yellow-400 text-slate-950 rounded-md hover:bg-yellow-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
            >
              <Video className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tag UAV Media with Active Fix</span>
            </button>
          )}
        </div>
      </div>

      {/* Honest Receiver Boundary Banner */}
      <div
        role="note"
        className="flex items-start gap-3 p-4 rounded-lg border border-yellow-400/35 bg-yellow-400/[0.06] text-xs text-slate-200"
      >
        <Radio className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-semibold text-yellow-300">
            Hardware &amp; Signal Provenance Boundary
          </p>
          <p className="text-slate-300 leading-relaxed">
            Web browsers cannot directly receive NavIC RF satellite signals. Live positioning
            requires a NavIC-compatible UAV GNSS receiver forwarding NMEA 0183 sentences to the
            backend <code className="font-mono text-yellow-300">/api/v1/navic/ingest</code> endpoint,
            or a validated uploaded NMEA log. Demonstration presets below are clearly marked as{' '}
            <span className="font-semibold text-white">Demonstration Data</span>.
          </p>
        </div>
      </div>

      {/* Primary Telemetry Readout Strip */}
      <section
        aria-label="NavIC receiver status and telemetry readout"
        className="border border-slate-800 bg-[#0B1324] rounded-lg overflow-hidden"
      >
        <div className="p-5 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Satellite className="w-4 h-4 text-yellow-400 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Navigation System: {snap?.systemName ?? 'NavIC'}
              </h2>
              <p className="text-xs text-slate-400">
                Backend Bridge: {backendStatus.connectionLabel}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
            <span
              className={
                snap?.dataOrigin === 'Live Receiver Telemetry'
                  ? 'text-emerald-400 font-semibold'
                  : snap?.dataOrigin === 'Uploaded NMEA Record'
                    ? 'text-sky-400 font-semibold'
                    : snap?.dataOrigin === 'Demonstration Data'
                      ? 'text-yellow-400 font-semibold'
                      : 'text-slate-400'
              }
            >
              {snap ? `● ${snap.dataOrigin}` : '○ No Active Navigation Record'}
            </span>
            {snap && (
              <>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="text-slate-300">{snap.sourceLabel}</span>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 divide-y md:divide-y-0 md:divide-x divide-slate-800 bg-[#080F1E]">
          <div className="p-4">
            <p className="text-[11px] text-slate-400">Receiver Status</p>
            <p
              className={`font-mono text-sm font-semibold mt-1 ${
                backendStatus.receiverConnected
                  ? 'text-emerald-400'
                  : snap
                    ? 'text-yellow-300'
                    : 'text-slate-300'
              }`}
            >
              {backendStatus.receiverConnected
                ? '✓ Connected'
                : snap
                  ? snap.connectionStatus
                  : 'Disconnected'}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[11px] text-slate-400">Latitude (WGS84)</p>
            <p className="font-mono text-base font-bold text-white tabular-nums mt-1">
              {snap?.latitude != null ? `${snap.latitude.toFixed(6)}°` : 'Not Received'}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[11px] text-slate-400">Longitude (WGS84)</p>
            <p className="font-mono text-base font-bold text-white tabular-nums mt-1">
              {snap?.longitude != null ? `${snap.longitude.toFixed(6)}°` : 'Not Received'}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[11px] text-slate-400">Altitude (MSL)</p>
            <p className="font-mono text-base font-bold text-white tabular-nums mt-1">
              {snap?.altitudeMeters != null ? `${snap.altitudeMeters.toFixed(1)} m` : 'Unavailable'}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[11px] text-slate-400">Receiver Accuracy Est.</p>
            <p className="font-mono text-base font-bold text-yellow-400 tabular-nums mt-1">
              {snap?.horizontalAccuracyMeters != null
                ? `±${snap.horizontalAccuracyMeters.toFixed(2)} m`
                : 'Not Reported'}
            </p>
            <p className="font-mono text-[10px] text-slate-400 mt-0.5 truncate">
              {snap?.accuracySource ?? 'Requires GST sentence'}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[11px] text-slate-400">Fix / DOP</p>
            <p className="font-mono text-sm font-semibold text-white tabular-nums mt-1">
              {snap ? `${snap.fixQuality} (${snap.fixMode})` : 'No Fix'}
            </p>
            <p className="font-mono text-[10px] text-slate-400 mt-0.5 tabular-nums">
              {snap?.hdop != null
                ? `HDOP ${snap.hdop} · PDOP ${snap.pdop ?? '—'}`
                : 'HDOP Unavailable'}
            </p>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-slate-300">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              UTC: <span className="text-white">{snap?.timestampUtc ?? 'Unavailable'}</span>
            </span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span>
              IST: <span className="text-yellow-300">{formatIstTimestamp(snap?.timestampUtc ?? null)}</span>
            </span>
          </div>
          <div>
            Constellations:{' '}
            <span className="text-white">
              {snap ? snap.constellations.join(', ') : 'Awaiting receiver or NMEA log'}
            </span>
          </div>
        </div>
      </section>

      {/* Main Split: NMEA Receiver Ingestion / Demo Presets + Satellite & Skyplot */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Receiver Data Integration & NMEA Record Upload */}
        <section
          aria-label="NavIC receiver data and NMEA ingestion"
          className="xl:col-span-5 border border-slate-800 bg-[#0B1324] rounded-lg p-5 space-y-5"
        >
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Receiver &amp; NMEA 0183 Data Integration
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Upload a validated NMEA log (<code className="font-mono">$GIGGA</code>,{' '}
              <code className="font-mono">$GNGGA</code>, <code className="font-mono">$GIRMC</code>,{' '}
              <code className="font-mono">$GIGSV</code>), paste NMEA sentences, or load an India
              demonstration corridor.
            </p>
          </div>

          {/* Demonstration NMEA Logs */}
          <div className="space-y-2">
            <p className="font-mono text-[11px] text-yellow-400">
              India Disaster Corridor Presets (Demonstration Data)
            </p>
            <div className="grid grid-cols-1 gap-2">
              {NAVIC_DEMO_PRESETS.map((preset) => {
                const isSelected = activeDemoPreset?.id === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setNmeaInput(preset.nmeaLog);
                      void handleLoadNmeaText(
                        preset.nmeaLog,
                        'Demonstration Data',
                        preset.title,
                        preset
                      );
                    }}
                    className={`text-left p-3 rounded-md border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400 ${
                      isSelected
                        ? 'border-yellow-400 bg-yellow-400/10'
                        : 'border-slate-800 bg-[#070D1A] hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white">{preset.title}</span>
                      <span className="font-mono text-[10px] text-yellow-400">DEMO</span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {preset.region} · {preset.constellationLabel}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {activeDemoPreset && snap && (
            <button
              type="button"
              onClick={handleDeployIndiaSurveyToMap}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-yellow-400 text-slate-950 rounded-md hover:bg-yellow-300 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
            >
              <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Plot India NavIC Survey on Disaster Map</span>
            </button>
          )}

          {/* File Upload & Paste NMEA */}
          <div className="pt-4 border-t border-slate-800 space-y-3">
            <label
              htmlFor="nmea-file-upload"
              className="flex items-center justify-center gap-2 border border-dashed border-slate-700 hover:border-yellow-400/70 rounded-md p-3 bg-[#070D1A] text-xs text-slate-200 cursor-pointer"
            >
              <Upload className="w-4 h-4 text-yellow-400" aria-hidden="true" />
              <span>Upload NMEA 0183 File (.nmea, .txt, .log)</span>
              <input
                id="nmea-file-upload"
                type="file"
                accept=".nmea,.txt,.log,text/plain"
                onChange={(e) => void handleNmeaFileUpload(e)}
                className="sr-only"
              />
            </label>

            <div>
              <label htmlFor="nmea-raw-textarea" className="block text-xs text-slate-400 mb-1">
                Or Paste Checksum-Verified NMEA 0183 Sentences
              </label>
              <textarea
                id="nmea-raw-textarea"
                rows={4}
                value={nmeaInput}
                onChange={(e) => setNmeaInput(e.target.value)}
                placeholder="$GIGGA,084215.00,1127.9720,N,07608.0280,E,4,07,0.8,912.4,M,-88.2,M,1.2,0014*6F"
                className="w-full p-2.5 font-mono text-[11px] bg-[#060B16] border border-slate-700 rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-yellow-400"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() =>
                  void handleLoadNmeaText(
                    nmeaInput,
                    'Uploaded NMEA Record',
                    'Pasted NMEA 0183 Record',
                    null
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#0F172A] border border-slate-700 text-white rounded-md hover:border-yellow-400/60 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
              >
                <FileCode2 className="w-3.5 h-3.5 text-yellow-400" aria-hidden="true" />
                <span>Validate &amp; Parse NMEA</span>
              </button>

              {snap && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectNavicSnapshot(null);
                    setActiveDemoPreset(null);
                    setNmeaError(null);
                    setNmeaWarnings([]);
                  }}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Clear Active Record
                </button>
              )}
            </div>

            {nmeaError && (
              <p role="alert" className="text-xs text-rose-400 font-medium">
                {nmeaError}
              </p>
            )}
            {nmeaWarnings.length > 0 && (
              <p className="text-[11px] text-amber-300 font-mono">
                {nmeaWarnings[0]}
              </p>
            )}
          </div>
        </section>

        {/* Right: Satellite Skyplot & Signal Telemetry */}
        <section
          aria-label="NavIC satellite visibility and signal table"
          className="xl:col-span-7 border border-slate-800 bg-[#0B1324] rounded-lg overflow-hidden"
        >
          <div className="p-5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Satellite &amp; Signal Information
              </h2>
              <p className="text-xs text-slate-400">
                Populated strictly from GSV/GSA sentences supplied by compatible hardware or
                validated NMEA logs
              </p>
            </div>
            <span className="font-mono text-xs text-slate-300 tabular-nums">
              In Use: {snap?.satellitesInUse ?? '—'} · In View: {snap?.satellitesInView ?? '—'}
            </span>
          </div>

          {!snap || snap.satellites.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-medium text-slate-200">
                No satellite-in-view (GSV) telemetry active
              </p>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Connect a NavIC receiver stream to <code className="font-mono">/api/v1/navic/ingest</code>,
                upload an NMEA log containing <code className="font-mono">$GIGSV</code> /{' '}
                <code className="font-mono">$GNGSV</code> sentences, or load an India demonstration
                corridor preset to inspect PRN elevation, azimuth, and SNR.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Azimuth / Elevation Polar Skyplot */}
              <div className="lg:col-span-5 p-5 border-b lg:border-b-0 lg:border-r border-slate-800 flex flex-col items-center justify-center bg-[#070D1A]">
                <svg
                  viewBox="0 0 220 220"
                  role="img"
                  aria-label="Polar skyplot of NavIC and multi-constellation satellites"
                  className="w-52 h-52"
                >
                  <circle cx="110" cy="110" r="90" fill="#060B16" stroke="#1E293B" strokeWidth="1" />
                  <circle cx="110" cy="110" r="60" fill="none" stroke="#1E293B" strokeDasharray="3 3" />
                  <circle cx="110" cy="110" r="30" fill="none" stroke="#1E293B" strokeDasharray="3 3" />
                  <line x1="110" y1="20" x2="110" y2="200" stroke="#1E293B" />
                  <line x1="20" y1="110" x2="200" y2="110" stroke="#1E293B" />
                  <text x="110" y="14" textAnchor="middle" fill="#94A3B8" fontSize="9" fontFamily="JetBrains Mono">N</text>
                  <text x="110" y="214" textAnchor="middle" fill="#94A3B8" fontSize="9" fontFamily="JetBrains Mono">S</text>
                  <text x="208" y="113" textAnchor="middle" fill="#94A3B8" fontSize="9" fontFamily="JetBrains Mono">E</text>
                  <text x="11" y="113" textAnchor="middle" fill="#94A3B8" fontSize="9" fontFamily="JetBrains Mono">W</text>

                  {snap.satellites.map((sat) => {
                    if (sat.elevationDeg === null || sat.azimuthDeg === null) return null;
                    const r = ((90 - Math.max(0, Math.min(90, sat.elevationDeg))) / 90) * 86;
                    const rad = ((sat.azimuthDeg - 90) * Math.PI) / 180;
                    const cx = 110 + r * Math.cos(rad);
                    const cy = 110 + r * Math.sin(rad);
                    const isNavic = sat.constellation === 'NavIC';
                    return (
                      <g key={`${sat.constellation}-${sat.prn}`}>
                        <circle
                          cx={cx}
                          cy={cy}
                          r={isNavic ? 7 : 5.5}
                          fill={isNavic ? '#FACC15' : '#38BDF8'}
                          stroke="#060B16"
                          strokeWidth="1.5"
                        />
                        <text
                          x={cx}
                          y={cy - 10}
                          textAnchor="middle"
                          fill={isNavic ? '#FACC15' : '#BAE6FD'}
                          fontSize="8.5"
                          fontFamily="JetBrains Mono"
                        >
                          {isNavic ? `I${sat.prn}` : sat.prn}
                        </text>
                      </g>
                    );
                  })}
                </svg>
                <div className="flex items-center gap-4 mt-3 text-[11px] font-mono">
                  <span className="text-yellow-400">● NavIC (IRNSS)</span>
                  <span className="text-sky-400">● Other GNSS</span>
                </div>
              </div>

              {/* Satellite Signal Table */}
              <div className="lg:col-span-7 overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-[11px] font-mono text-slate-400 bg-[#080F1E]">
                      <th className="py-2.5 px-4 font-medium">PRN</th>
                      <th className="py-2.5 px-3 font-medium">System</th>
                      <th className="py-2.5 px-3 font-medium text-right">Elev</th>
                      <th className="py-2.5 px-3 font-medium text-right">Azim</th>
                      <th className="py-2.5 px-3 font-medium text-right">SNR</th>
                      <th className="py-2.5 px-4 font-medium text-right">Solution</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 text-xs font-mono tabular-nums">
                    {snap.satellites.map((sat) => (
                      <tr key={`${sat.constellation}-${sat.prn}`} className="hover:bg-slate-800/40">
                        <td className="py-2 px-4 text-white font-semibold">
                          {sat.constellation === 'NavIC' ? `IRNSS-${sat.prn}` : sat.prn}
                        </td>
                        <td
                          className={`py-2 px-3 ${
                            sat.constellation === 'NavIC' ? 'text-yellow-400' : 'text-sky-400'
                          }`}
                        >
                          {sat.constellation}
                        </td>
                        <td className="py-2 px-3 text-right text-slate-300">
                          {sat.elevationDeg !== null ? `${sat.elevationDeg}°` : '—'}
                        </td>
                        <td className="py-2 px-3 text-right text-slate-300">
                          {sat.azimuthDeg !== null ? `${sat.azimuthDeg}°` : '—'}
                        </td>
                        <td className="py-2 px-3 text-right text-white">
                          {sat.snrDbHz !== null ? `${sat.snrDbHz} dB-Hz` : '—'}
                        </td>
                        <td className="py-2 px-4 text-right">
                          <span className={sat.inUse ? 'text-emerald-400' : 'text-slate-500'}>
                            {sat.inUse ? 'In Use' : 'Tracked'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Accuracy Evaluation Against Reference Coordinates */}
      <section
        aria-label="NavIC georeferencing accuracy evaluation"
        className="border border-slate-800 bg-[#0B1324] rounded-lg overflow-hidden"
      >
        <div className="p-5 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Target className="w-4 h-4 text-yellow-400 shrink-0 mt-1" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                NavIC Position Accuracy Evaluation (10-Metre Target)
              </h2>
              <p className="text-xs text-slate-400">
                Compares the active NavIC/NMEA position against known reference survey coordinates
                using geodesic Haversine distance
              </p>
            </div>
          </div>
          <span className="font-mono text-xs text-slate-300">
            Target: &le; 10.00 m Mean Positional Error
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-slate-800 divide-y lg:divide-y-0 lg:divide-x divide-slate-800 bg-[#080F1E]">
          <div className="p-4">
            <p className="text-[11px] text-slate-400">Target Threshold</p>
            <p className="font-mono text-lg font-bold text-white tabular-nums mt-1">&le; 10.00 m</p>
          </div>
          <div className="p-4">
            <p className="text-[11px] text-slate-400">Mean Positional Error (MAE)</p>
            <p className="font-mono text-lg font-bold text-yellow-400 tabular-nums mt-1">
              {hasMeasurements && accuracyReport.maeMeters !== null
                ? `${accuracyReport.maeMeters.toFixed(2)} m`
                : 'Not Measured'}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[11px] text-slate-400">Planar RMSE</p>
            <p className="font-mono text-lg font-bold text-white tabular-nums mt-1">
              {hasMeasurements && accuracyReport.rmseMeters !== null
                ? `${accuracyReport.rmseMeters.toFixed(2)} m`
                : 'Not Measured'}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[11px] text-slate-400">Target Status</p>
            {!hasMeasurements ? (
              <p className="font-mono text-xs font-semibold text-amber-300 mt-1.5">
                Unmeasured (No Reference Coordinates)
              </p>
            ) : targetAchieved ? (
              <p className="font-mono text-xs font-semibold text-emerald-400 mt-1.5">
                ✓ Achieved (&le; 10m · {accuracyReport.pointCount} ref)
              </p>
            ) : (
              <p className="font-mono text-xs font-semibold text-rose-400 mt-1.5">
                ▲ Exceeds 10m Target ({accuracyReport.pointCount} ref)
              </p>
            )}
          </div>
        </div>

        <form
          onSubmit={handleMeasureNavicError}
          className="p-4 border-b border-slate-800 bg-[#070D1A] flex flex-wrap items-end gap-3 text-xs"
        >
          <div>
            <label htmlFor="navic-ref-label" className="block text-slate-400 mb-1">
              Reference Point Label
            </label>
            <input
              id="navic-ref-label"
              type="text"
              maxLength={60}
              value={refLabel}
              onChange={(e) => setRefLabel(e.target.value)}
              className="px-3 py-1.5 bg-[#060B16] border border-slate-700 rounded-md text-white focus:outline-none focus:border-yellow-400 w-48"
            />
          </div>
          <div>
            <label htmlFor="navic-ref-lat" className="block text-slate-400 mb-1">
              Reference Lat
            </label>
            <input
              id="navic-ref-lat"
              type="text"
              value={refLat}
              onChange={(e) => setRefLat(e.target.value)}
              placeholder="11.46623"
              className="px-3 py-1.5 font-mono bg-[#060B16] border border-slate-700 rounded-md text-white focus:outline-none focus:border-yellow-400 w-32"
            />
          </div>
          <div>
            <label htmlFor="navic-ref-lng" className="block text-slate-400 mb-1">
              Reference Lng
            </label>
            <input
              id="navic-ref-lng"
              type="text"
              value={refLng}
              onChange={(e) => setRefLng(e.target.value)}
              placeholder="76.13384"
              className="px-3 py-1.5 font-mono bg-[#060B16] border border-slate-700 rounded-md text-white focus:outline-none focus:border-yellow-400 w-32"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 font-semibold bg-yellow-400 text-slate-950 rounded-md hover:bg-yellow-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
          >
            <Compass className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Compare Against Reference</span>
          </button>
          {accuracyFormError && (
            <span role="alert" className="text-rose-400 font-medium">
              {accuracyFormError}
            </span>
          )}
        </form>

        {accuracyReport.residuals.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] font-mono text-slate-400 bg-[#080F1E]">
                  <th className="py-2.5 px-5 font-medium">Benchmark</th>
                  <th className="py-2.5 px-4 font-medium">NavIC Observed</th>
                  <th className="py-2.5 px-4 font-medium">Reference Coordinate</th>
                  <th className="py-2.5 px-4 font-medium text-right">Error (m)</th>
                  <th className="py-2.5 px-5 font-medium text-right">10m Target</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-xs font-mono tabular-nums">
                {accuracyReport.residuals.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 px-5 font-sans font-medium text-white">{r.label}</td>
                    <td className="py-2.5 px-4 text-slate-300">
                      {r.observedLat.toFixed(5)}, {r.observedLng.toFixed(5)}
                    </td>
                    <td className="py-2.5 px-4 text-emerald-400">
                      {r.referenceLat.toFixed(5)}, {r.referenceLng.toFixed(5)}
                    </td>
                    <td className="py-2.5 px-4 text-right text-yellow-400 font-semibold">
                      {r.errorMeters.toFixed(2)} m
                    </td>
                    <td
                      className={`py-2.5 px-5 text-right ${
                        r.withinTolerance ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {r.withinTolerance ? '✓ Achieved' : '▲ Exceeds'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
