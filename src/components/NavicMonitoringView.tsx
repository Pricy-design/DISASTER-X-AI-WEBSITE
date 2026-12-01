import {
  CheckCircle2,
  Compass,
  FileUp,
  Info,
  MapPin,
  Radio,
  Satellite,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { ChangeEvent, useEffect, useState } from 'react';
import { INDIA_NAVIC_MISSIONS, SAMPLE_NAVIC_NMEA_LOGS } from '../data/indiaNavicData';
import {
  AppView,
  GroundControlPoint,
  MissionAssessment,
  NavicFixRecord,
} from '../types/disaster';
import { MAX_NMEA_PAYLOAD_BYTES, parseNmeaPayload } from '../utils/nmeaParser';
import { GeoreferencingPanel } from './GeoreferencingPanel';

interface NavicMonitoringViewProps {
  missions: MissionAssessment[];
  activeMission: MissionAssessment;
  activeNavicFix: NavicFixRecord | null;
  gcpList: GroundControlPoint[];
  onSetNavicFix: (fix: NavicFixRecord | null) => void;
  onAddGcp: (gcp: GroundControlPoint) => void;
  onLoadIndiaMission: (mission: MissionAssessment, targetView?: AppView) => void;
  onNavigate: (view: AppView) => void;
}

interface ServerNavicStatus {
  navigationSystem: string;
  connected: boolean;
  receiverBridgeConfigured: boolean;
  protocol: string;
  supportedConstellations: string[];
  note: string;
}

function formatLat(lat: number | null): string {
  if (lat === null) return '—';
  const dir = lat >= 0 ? 'N' : 'S';
  return `${Math.abs(lat).toFixed(5)}° ${dir}`;
}

function formatLng(lng: number | null): string {
  if (lng === null) return '—';
  const dir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lng).toFixed(5)}° ${dir}`;
}

export function NavicMonitoringView({
  missions,
  activeMission,
  activeNavicFix,
  gcpList,
  onSetNavicFix,
  onAddGcp,
  onLoadIndiaMission,
  onNavigate,
}: NavicMonitoringViewProps) {
  const [serverStatus, setServerStatus] = useState<ServerNavicStatus | null>(null);
  const [nmeaInput, setNmeaInput] = useState<string>('');
  const [receiverLabel, setReceiverLabel] = useState<string>('UAV NavIC L5/S Receiver');
  const [parseError, setParseError] = useState<string | null>(null);
  const [isParsing, setIsParsing] = useState(false);

  useEffect(() => {
    let active = true;
    if (typeof fetch !== 'function') return;

    fetch('/api/v1/navic/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ServerNavicStatus | null) => {
        if (active && data) setServerStatus(data);
      })
      .catch(() => {
        // Offline / test fallback handled cleanly in UI
      });

    return () => {
      active = false;
    };
  }, []);

  const ingestNmeaText = async (
    rawText: string,
    provenance: 'Uploaded NMEA Record' | 'Demonstration Data'
  ) => {
    setParseError(null);
    if (!rawText.trim()) {
      setParseError('Enter or upload valid NMEA-0183 sentences before parsing.');
      return;
    }
    if (rawText.length > MAX_NMEA_PAYLOAD_BYTES) {
      setParseError('NMEA payload exceeds the 256 KB maximum limit.');
      return;
    }

    setIsParsing(true);
    try {
      let parsed: NavicFixRecord | null = null;
      if (typeof fetch === 'function') {
        try {
          const res = await fetch('/api/v1/navic/nmea', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              rawNmea: rawText,
              provenance,
              receiverModel: receiverLabel,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as { fix?: NavicFixRecord };
            if (data.fix) parsed = data.fix;
          } else {
            const errJson = (await res.json()) as { error?: string };
            throw new Error(errJson.error || 'Server rejected NMEA payload.');
          }
        } catch (err) {
          // If server route is unavailable in isolated unit tests, fall back to shared parser
          if (err instanceof TypeError) {
            parsed = parseNmeaPayload(rawText, {
              provenance,
              receiverModel: receiverLabel,
            });
          } else {
            throw err;
          }
        }
      }

      if (!parsed) {
        parsed = parseNmeaPayload(rawText, {
          provenance,
          receiverModel: receiverLabel,
        });
      }

      onSetNavicFix(parsed);
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'Unable to parse NMEA-0183 navigation record.'
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleNmeaFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParseError(null);

    if (file.size === 0) {
      setParseError('Uploaded NMEA file is empty.');
      return;
    }
    if (file.size > MAX_NMEA_PAYLOAD_BYTES) {
      setParseError('NMEA log file exceeds 256 KB limit.');
      return;
    }

    const text = await file.text();
    setNmeaInput(text);
    await ingestNmeaText(text, 'Uploaded NMEA Record');
  };

  const connectionStatusLabel = activeNavicFix
    ? activeNavicFix.connectionStatus
    : serverStatus?.connected
      ? 'Connected (Hardware Bridge Ready)'
      : 'Disconnected — No Hardware Stream';

  const activeProvenance = activeNavicFix?.provenance ?? 'Unavailable';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs text-yellow-400">
            Navigation System: NavIC (IRNSS) · Multi-Constellation GNSS Ready
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
            NavIC Georeferencing &amp; Receiver Telemetry
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('analysis')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-100 border border-slate-700 bg-[#0F172A] rounded-md hover:border-yellow-400/60 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
          >
            <Compass className="w-3.5 h-3.5 text-yellow-400" aria-hidden="true" />
            <span>Geotag UAV Media</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('map')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-yellow-400 text-slate-950 rounded-md hover:bg-yellow-300 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
          >
            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Open Disaster Map</span>
          </button>
        </div>
      </div>

      {/* Honest Receiver Boundary Notice */}
      <div
        role="note"
        className="flex items-start gap-3 p-4 rounded-lg border border-yellow-400/35 bg-yellow-400/[0.06] text-xs text-slate-200"
      >
        <Info className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-semibold text-yellow-300">
            Hardware Integrity Notice — Browser Does Not Directly Receive NavIC RF Signals
          </p>
          <p className="text-slate-300 leading-relaxed">
            Web browsers cannot read NavIC (L5/S-band) satellite RF directly. Valid navigation data
            must originate from a NavIC-compatible UAV GNSS receiver connected via the server
            bridge (<span className="font-mono text-slate-200">/api/v1/navic/status</span>) or
            validated uploaded NMEA-0183 logs. Static demonstration samples are explicitly marked
            and never simulate live satellite tracking.
          </p>
        </div>
      </div>

      {/* Receiver Status & KPI Strip */}
      <section
        aria-label="NavIC receiver telemetry summary"
        className="border border-slate-800 bg-[#0B1324] rounded-lg overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-slate-800 bg-[#080F1E] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 font-semibold text-white">
              <Satellite className="w-4 h-4 text-yellow-400" aria-hidden="true" />
              <span>
                System: {activeNavicFix?.navigationSystem ?? 'NavIC (IRNSS)'}
              </span>
            </span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span
              className={`font-mono font-semibold ${
                activeProvenance === 'Live Receiver Hardware'
                  ? 'text-emerald-400'
                  : activeProvenance === 'Uploaded NMEA Record'
                    ? 'text-sky-400'
                    : activeProvenance === 'Demonstration Data'
                      ? 'text-amber-300'
                      : 'text-slate-400'
              }`}
            >
              Status: {connectionStatusLabel}
            </span>
          </div>

          <div className="flex items-center gap-3 font-mono text-[11px] text-slate-400">
            <span>Provenance: {activeProvenance}</span>
            {activeNavicFix && (
              <button
                type="button"
                onClick={() => onSetNavicFix(null)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-700 text-slate-300 hover:text-white hover:border-slate-500 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
              >
                <Trash2 className="w-3 h-3" aria-hidden="true" />
                <span>Disconnect / Clear</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-800">
          <div className="p-5">
            <p className="text-xs text-slate-400">Latitude / Longitude (WGS84)</p>
            <p className="mt-2 font-mono text-base font-bold text-white tabular-nums">
              {activeNavicFix && activeNavicFix.lat !== null && activeNavicFix.lng !== null
                ? `${formatLat(activeNavicFix.lat)}, ${formatLng(activeNavicFix.lng)}`
                : 'Unavailable'}
            </p>
            <p className="mt-1 font-mono text-[11px] text-slate-400">
              {activeNavicFix
                ? `Constellations: ${activeNavicFix.constellations.join(', ') || 'Unspecified'}`
                : 'Awaiting NMEA / receiver fix'}
            </p>
          </div>

          <div className="p-5">
            <p className="text-xs text-slate-400">Altitude (MSL) &amp; Fix State</p>
            <p className="mt-2 font-mono text-base font-bold text-white tabular-nums">
              {activeNavicFix && activeNavicFix.altitudeMeters !== null
                ? `${activeNavicFix.altitudeMeters.toFixed(1)} m`
                : 'Unavailable'}
            </p>
            <p className="mt-1 font-mono text-[11px] text-yellow-400">
              {activeNavicFix ? activeNavicFix.fixQualityLabel : 'No Fix'}
            </p>
          </div>

          <div className="p-5">
            <p className="text-xs text-slate-400">Timestamp &amp; DOP Metrics</p>
            <p className="mt-2 font-mono text-sm font-semibold text-white tabular-nums truncate">
              {activeNavicFix?.timestampUtc ?? 'Unavailable'}
            </p>
            <p className="mt-1 font-mono text-[11px] text-slate-400 tabular-nums">
              {activeNavicFix && activeNavicFix.hdop !== null
                ? `HDOP ${activeNavicFix.hdop} · PDOP ${activeNavicFix.pdop ?? '—'} · VDOP ${activeNavicFix.vdop ?? '—'}`
                : 'HDOP / PDOP / VDOP unavailable'}
            </p>
          </div>

          <div className="p-5">
            <p className="text-xs text-slate-400">Receiver Accuracy Estimate</p>
            <p className="mt-2 font-mono text-base font-bold text-yellow-400 tabular-nums">
              {activeNavicFix && activeNavicFix.accuracyEstimateMeters !== null
                ? `±${activeNavicFix.accuracyEstimateMeters.toFixed(2)} m`
                : 'Unavailable'}
            </p>
            <p className="mt-1 font-mono text-[11px] text-slate-400">
              {activeNavicFix
                ? activeNavicFix.accuracyEstimateSource
                : 'Not supplied by receiver'}
            </p>
          </div>
        </div>
      </section>

      {/* Split: NMEA Receiver Ingestion + India NavIC Disaster Scenarios */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section
          aria-label="NMEA-0183 NavIC receiver integration"
          className="xl:col-span-7 border border-slate-800 bg-[#0B1324] rounded-lg p-5 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
            <div className="flex items-start gap-2.5">
              <Radio className="w-4 h-4 text-yellow-400 shrink-0 mt-1" aria-hidden="true" />
              <div>
                <h2 className="font-display text-base font-semibold text-white">
                  NMEA-0183 Receiver Record &amp; Hardware Bridge
                </h2>
                <p className="text-xs text-slate-400">
                  Ingests NavIC (<span className="font-mono">$GIGGA/$GIGSA/$GIGSV</span>) and
                  multi-constellation (<span className="font-mono">$GN*/$GP*</span>) records
                </p>
              </div>
            </div>
            <span className="font-mono text-[11px] text-slate-400">
              Bridge: {serverStatus?.receiverBridgeConfigured ? 'Configured' : 'Not Connected'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label htmlFor="navic-receiver-model" className="block text-slate-400 mb-1">
                Receiver Hardware / Profile Label
              </label>
              <input
                id="navic-receiver-model"
                type="text"
                maxLength={80}
                value={receiverLabel}
                onChange={(e) => setReceiverLabel(e.target.value)}
                className="w-full px-3 py-1.5 bg-[#060B16] border border-slate-700 rounded-md text-white focus:outline-none focus:border-yellow-400"
              />
            </div>
            <div className="flex items-end">
              <label
                htmlFor="navic-nmea-file-input"
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 font-medium border border-slate-700 bg-[#060B16] text-slate-100 rounded-md hover:border-yellow-400/60 cursor-pointer"
              >
                <FileUp className="w-3.5 h-3.5 text-yellow-400" aria-hidden="true" />
                <span>Upload .nmea / .log File</span>
                <input
                  id="navic-nmea-file-input"
                  type="file"
                  accept=".nmea,.txt,.log,text/plain"
                  onChange={(e) => void handleNmeaFileChange(e)}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          <div>
            <label htmlFor="navic-nmea-textarea" className="block text-xs text-slate-400 mb-1.5">
              Paste Standard NMEA-0183 Sentences (Max 256 KB, Checksum Verified)
            </label>
            <textarea
              id="navic-nmea-textarea"
              rows={5}
              value={nmeaInput}
              onChange={(e) => setNmeaInput(e.target.value)}
              placeholder="$GIGGA,101530.00,2608.6700,N,09144.1720,E,1,07,0.8,112.4,M,-34.2,M,,*..."
              className="w-full p-3 font-mono text-xs bg-[#060B16] border border-slate-700 rounded-md text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-yellow-400"
            />
          </div>

          {parseError && (
            <p role="alert" className="text-xs text-rose-400 font-medium">
              {parseError}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <button
              type="button"
              disabled={isParsing}
              onClick={() => void ingestNmeaText(nmeaInput, 'Uploaded NMEA Record')}
              className="px-4 py-2 font-semibold bg-yellow-400 text-slate-950 rounded-md hover:bg-yellow-300 disabled:opacity-60 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
            >
              {isParsing ? 'Validating NMEA...' : 'Parse Uploaded NMEA Record'}
            </button>

            <button
              type="button"
              onClick={() => {
                setNmeaInput(SAMPLE_NAVIC_NMEA_LOGS.guwahatiNavic);
                void ingestNmeaText(SAMPLE_NAVIC_NMEA_LOGS.guwahatiNavic, 'Demonstration Data');
              }}
              className="px-3 py-2 font-medium border border-slate-700 bg-[#070D1A] text-slate-200 rounded-md hover:border-yellow-400/60 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
            >
              Load Guwahati NavIC Demo
            </button>

            <button
              type="button"
              onClick={() => {
                setNmeaInput(SAMPLE_NAVIC_NMEA_LOGS.puriMultiConstellation);
                void ingestNmeaText(
                  SAMPLE_NAVIC_NMEA_LOGS.puriMultiConstellation,
                  'Demonstration Data'
                );
              }}
              className="px-3 py-2 font-medium border border-slate-700 bg-[#070D1A] text-slate-200 rounded-md hover:border-yellow-400/60 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
            >
              Load Puri Multi-GNSS Demo
            </button>
          </div>

          {activeNavicFix && (
            <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
              <span>
                Sentences Parsed: {activeNavicFix.rawSentencesCount} · Valid Checksums:{' '}
                {activeNavicFix.validChecksumCount}
              </span>
              {activeNavicFix.invalidChecksumCount > 0 && (
                <span className="text-rose-400">
                  Rejected Checksums: {activeNavicFix.invalidChecksumCount}
                </span>
              )}
            </div>
          )}
        </section>

        {/* India NavIC Disaster Scenarios */}
        <section
          aria-label="India NavIC disaster demonstration scenarios"
          className="xl:col-span-5 border border-slate-800 bg-[#0B1324] rounded-lg p-5 space-y-4"
        >
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              India Disaster Response Scenarios (NavIC Tagged)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Load demonstration missions into the Disaster Map, Damage Assessment, and Geo Reports
            </p>
          </div>

          <div className="space-y-3">
            {INDIA_NAVIC_MISSIONS.map((m) => {
              const alreadyLoaded = missions.some((existing) => existing.id === m.id);
              const isSelected = activeMission.id === m.id;
              return (
                <div
                  key={m.id}
                  className={`p-4 rounded-md border space-y-2.5 text-xs ${
                    isSelected
                      ? 'border-yellow-400/70 bg-yellow-400/[0.04]'
                      : 'border-slate-800 bg-[#070D1A]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-white">{m.name}</p>
                      <p className="text-slate-400 mt-0.5">{m.sector}</p>
                    </div>
                    <span className="font-mono text-[11px] text-yellow-400 shrink-0">
                      {m.gnss.navigationSystem}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-slate-300 tabular-nums">
                    <span>
                      {formatLat(m.centerLat)}, {formatLng(m.centerLng)}
                    </span>
                    <span>·</span>
                    <span>Alt {m.altitudeMeters} m</span>
                    <span>·</span>
                    <span>{m.detections.length} detections</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onLoadIndiaMission(m, 'map')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold bg-yellow-400 text-slate-950 rounded hover:bg-yellow-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
                    >
                      <MapPin className="w-3 h-3" aria-hidden="true" />
                      <span>{alreadyLoaded ? 'View on Map' : 'Load & View Map'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onLoadIndiaMission(m, 'damage')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium border border-slate-700 text-slate-200 rounded hover:border-yellow-400/60 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
                    >
                      <ShieldAlert className="w-3 h-3 text-yellow-400" aria-hidden="true" />
                      <span>Damage Triage</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onLoadIndiaMission(m, 'reports')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium border border-slate-700 text-slate-200 rounded hover:border-yellow-400/60 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
                    >
                      <CheckCircle2 className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                      <span>Geo Report</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Satellite & Signal Visibility Table */}
      <section
        aria-label="NavIC and GNSS satellite signal telemetry"
        className="border border-slate-800 bg-[#0B1324] rounded-lg overflow-hidden"
      >
        <div className="p-5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Satellite Constellation &amp; Signal Telemetry
            </h2>
            <p className="text-xs text-slate-400">
              Populated strictly from uploaded NMEA GSV/GSA records or compatible receiver hardware
            </p>
          </div>
          <span className="font-mono text-xs text-slate-300 tabular-nums">
            {activeNavicFix ? `${activeNavicFix.satellites.length} satellites reported` : '0 satellites'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] font-mono text-slate-400 bg-[#080F1E]">
                <th className="py-3 px-5 font-medium">PRN / SV ID</th>
                <th className="py-3 px-4 font-medium">Constellation</th>
                <th className="py-3 px-4 font-medium text-right">Elevation</th>
                <th className="py-3 px-4 font-medium text-right">Azimuth</th>
                <th className="py-3 px-4 font-medium text-right">C/N0 Signal (dB-Hz)</th>
                <th className="py-3 px-5 font-medium text-right">Fix Participation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-xs">
              {!activeNavicFix || activeNavicFix.satellites.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 px-6 text-center text-slate-400">
                    Unavailable — No satellite signal records loaded. Connect a NavIC-compatible
                    receiver via backend bridge or parse an NMEA-0183 log containing GSV/GSA
                    sentences.
                  </td>
                </tr>
              ) : (
                activeNavicFix.satellites.map((sat) => (
                  <tr key={`${sat.constellation}-${sat.prn}`} className="hover:bg-slate-800/40">
                    <td className="py-3 px-5 font-mono font-semibold text-white">{sat.prn}</td>
                    <td
                      className={`py-3 px-4 font-mono ${
                        sat.constellation === 'NavIC' ? 'text-yellow-400 font-semibold' : 'text-sky-300'
                      }`}
                    >
                      {sat.constellation === 'NavIC' ? 'NavIC (IRNSS)' : sat.constellation}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-300">
                      {sat.elevationDeg !== null ? `${sat.elevationDeg}°` : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-300">
                      {sat.azimuthDeg !== null ? `${sat.azimuthDeg}°` : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-white font-semibold">
                      {sat.snrDbHz !== null ? `${sat.snrDbHz} dB-Hz` : '—'}
                    </td>
                    <td
                      className={`py-3 px-5 text-right font-mono ${
                        sat.usedInFix ? 'text-emerald-400' : 'text-slate-400'
                      }`}
                    >
                      {sat.usedInFix ? '✓ Used in Fix' : 'Tracked Only'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Georeferencing Accuracy Evaluation */}
      <GeoreferencingPanel
        activeMission={activeMission}
        gcpList={gcpList}
        onAddGcp={onAddGcp}
      />
    </div>
  );
}
