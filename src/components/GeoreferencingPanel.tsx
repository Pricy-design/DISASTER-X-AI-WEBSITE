import { Compass, Plus, Satellite, Target } from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { GroundControlPoint, MissionAssessment } from '../types/disaster';
import { computeGeoreferencingAccuracy } from '../utils/analytics';
import { sanitizeInputText, validateCoordinates } from '../utils/validation';

interface GeoreferencingPanelProps {
  activeMission: MissionAssessment;
  gcpList: GroundControlPoint[];
  onAddGcp: (gcp: GroundControlPoint) => void;
  onJumpToPoint?: (lat: number, lng: number) => void;
}

export function GeoreferencingPanel({
  activeMission,
  gcpList,
  onAddGcp,
  onJumpToPoint,
}: GeoreferencingPanelProps) {
  const [scopeAllSectors, setScopeAllSectors] = useState(false);
  const [refLabel, setRefLabel] = useState('Field Benchmark Point');
  const [refLat, setRefLat] = useState(activeMission.centerLat.toFixed(5));
  const [refLng, setRefLng] = useState(activeMission.centerLng.toFixed(5));
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setRefLat(activeMission.centerLat.toFixed(5));
    setRefLng(activeMission.centerLng.toFixed(5));
    setFormError(null);
  }, [activeMission.id, activeMission.centerLat, activeMission.centerLng]);

  const scopedGcps = useMemo(
    () =>
      scopeAllSectors
        ? gcpList
        : gcpList.filter((g) => g.missionId === activeMission.id),
    [gcpList, scopeAllSectors, activeMission.id]
  );

  const accuracy = useMemo(
    () => computeGeoreferencingAccuracy(scopedGcps, 10),
    [scopedGcps]
  );

  const handleAddReferenceCheck = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const coordCheck = validateCoordinates(refLat, refLng);
    if (!coordCheck.valid || coordCheck.lat === undefined || coordCheck.lng === undefined) {
      setFormError(coordCheck.error ?? 'Invalid reference coordinates.');
      return;
    }

    const cleanLabel = sanitizeInputText(refLabel, 60) || 'Operator Reference Point';
    const targetDetection = activeMission.detections[0];
    const observedLat = targetDetection ? targetDetection.lat : activeMission.centerLat;
    const observedLng = targetDetection ? targetDetection.lng : activeMission.centerLng;

    onAddGcp({
      id: `gcp-custom-${Date.now().toString(36)}`,
      missionId: activeMission.id,
      label: cleanLabel,
      observedLat,
      observedLng,
      referenceLat: coordCheck.lat,
      referenceLng: coordCheck.lng,
      referenceSource: 'Operator Reference Entry',
    });
  };

  const hasMeasurements = accuracy.pointCount > 0 && accuracy.maeMeters !== null;
  const targetMet = accuracy.maeMeters !== null && accuracy.maeMeters <= 10;

  return (
    <div className="space-y-6">
      {/* Module 3: Georeferencing Telemetry & Camera Orientation */}
      <section
        aria-label="Georeferencing metadata and orientation"
        className="border border-slate-800 bg-[#0B1324] rounded-lg p-5 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-800">
          <div className="flex items-start gap-2.5">
            <Satellite className="w-4 h-4 text-yellow-400 shrink-0 mt-1" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Georeferencing, GNSS &amp; Camera Orientation Metadata
              </h2>
              <p className="text-xs text-slate-400">
                Active sensor telemetry for {activeMission.name} ({activeMission.sensorPlatform})
              </p>
            </div>
          </div>
          <span className="font-mono text-[11px] text-slate-400">
            {activeMission.isSample ? 'Sample Telemetry' : 'Operator Upload Metadata'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 text-xs">
          {/* Position & Altitude */}
          <div className="p-4 rounded-md border border-slate-800 bg-[#070D1A] space-y-2">
            <p className="font-mono text-[11px] text-yellow-400">Position &amp; Altitude</p>
            <div className="space-y-1 font-mono tabular-nums">
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Latitude</span>
                <span className="text-white">{activeMission.centerLat.toFixed(5)}°</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Longitude</span>
                <span className="text-white">{activeMission.centerLng.toFixed(5)}°</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Altitude</span>
                <span className="text-white">
                  {activeMission.altitudeMeters !== null
                    ? `${activeMission.altitudeMeters.toLocaleString()} m`
                    : 'Unavailable'}
                </span>
              </div>
            </div>
          </div>

          {/* Acquisition Timestamps */}
          <div className="p-4 rounded-md border border-slate-800 bg-[#070D1A] space-y-2">
            <p className="font-mono text-[11px] text-yellow-400">Timestamps &amp; Sensor</p>
            <div className="space-y-1 font-mono tabular-nums">
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Captured UTC</span>
                <span className="text-white truncate">
                  {activeMission.capturedAt.replace('T', ' ').replace('Z', '')}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Source</span>
                <span className="text-white">{activeMission.acquisitionSource}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">GSD</span>
                <span className="text-white">{activeMission.spatialResolutionMeters} m/px</span>
              </div>
            </div>
          </div>

          {/* GNSS Information */}
          <div className="p-4 rounded-md border border-slate-800 bg-[#070D1A] space-y-2">
            <p className="font-mono text-[11px] text-yellow-400">GNSS Receiver State</p>
            <div className="space-y-1 font-mono tabular-nums">
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">System</span>
                <span className="text-white truncate">
                  {activeMission.gnss.systemName ?? 'Standard GNSS'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Fix / Origin</span>
                <span
                  className={
                    activeMission.gnss.fixType === 'Unavailable'
                      ? 'text-slate-400'
                      : 'text-emerald-400'
                  }
                >
                  {activeMission.gnss.fixType}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">SV / HDOP</span>
                <span className="text-white">
                  {activeMission.gnss.satelliteCount !== null && activeMission.gnss.hdop !== null
                    ? `${activeMission.gnss.satelliteCount} SV · ${activeMission.gnss.hdop}`
                    : 'Unavailable'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Rx Est. Acc</span>
                <span className="text-slate-200">
                  {activeMission.gnss.horizontalAccuracyMeters != null
                    ? `±${activeMission.gnss.horizontalAccuracyMeters.toFixed(2)} m`
                    : 'Not Reported'}
                </span>
              </div>
            </div>
          </div>

          {/* Camera Orientation Metadata */}
          <div className="p-4 rounded-md border border-slate-800 bg-[#070D1A] space-y-2">
            <p className="font-mono text-[11px] text-yellow-400">Camera Orientation</p>
            <div className="space-y-1 font-mono tabular-nums">
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Pitch / Roll</span>
                <span className="text-white">
                  {activeMission.cameraOrientation.pitchDeg !== null &&
                  activeMission.cameraOrientation.rollDeg !== null
                    ? `${activeMission.cameraOrientation.pitchDeg}° / ${activeMission.cameraOrientation.rollDeg}°`
                    : 'Unavailable'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Yaw (Heading)</span>
                <span className="text-white">
                  {activeMission.cameraOrientation.yawDeg !== null
                    ? `${activeMission.cameraOrientation.yawDeg}°`
                    : 'Unavailable'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">FOV / Intrinsics</span>
                <span className="text-white">
                  {activeMission.cameraOrientation.focalLengthMm != null
                    ? `${activeMission.cameraOrientation.focalLengthMm}mm · ${activeMission.cameraOrientation.fovDeg ?? '—'}°`
                    : activeMission.cameraOrientation.fovDeg !== null
                      ? `${activeMission.cameraOrientation.fovDeg}°`
                      : activeMission.cameraOrientation.source}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Module 6: Georeferencing Accuracy Evaluation Panel */}
      <section
        aria-label="Georeferencing accuracy evaluation"
        className="border border-slate-800 bg-[#0B1324] rounded-lg overflow-hidden"
      >
        <div className="p-5 border-b border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <Target className="w-4 h-4 text-yellow-400 shrink-0 mt-1" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Georeferencing Accuracy Evaluation (Target &le; 10.00 m Mean Positional Error)
              </h2>
              <p className="text-xs text-slate-400">
                Haversine planar residual calculation comparing observed telemetry against reference
                coordinates
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2" role="group" aria-label="Accuracy evaluation scope">
            <button
              type="button"
              aria-pressed={!scopeAllSectors}
              onClick={() => setScopeAllSectors(false)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400 ${
                !scopeAllSectors
                  ? 'bg-yellow-400 text-slate-950 border-yellow-400 font-semibold'
                  : 'bg-[#070D1A] text-slate-300 border-slate-800 hover:border-slate-600'
              }`}
            >
              Active Mission ({gcpList.filter((g) => g.missionId === activeMission.id).length})
            </button>
            <button
              type="button"
              aria-pressed={scopeAllSectors}
              onClick={() => setScopeAllSectors(true)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400 ${
                scopeAllSectors
                  ? 'bg-yellow-400 text-slate-950 border-yellow-400 font-semibold'
                  : 'bg-[#070D1A] text-slate-300 border-slate-800 hover:border-slate-600'
              }`}
            >
              All Sample Benchmarks ({gcpList.length})
            </button>
          </div>
        </div>

        {/* Summary Metrics & Target Evaluation Status */}
        <div className="grid grid-cols-2 lg:grid-cols-5 border-b border-slate-800 divide-y lg:divide-y-0 lg:divide-x divide-slate-800 bg-[#080F1E]">
          <div className="p-4">
            <p className="text-[11px] text-slate-400">Target Threshold</p>
            <p className="font-mono text-lg font-bold text-white tabular-nums mt-1">&le; 10.00 m</p>
          </div>
          <div className="p-4">
            <p className="text-[11px] text-slate-400">Mean Positional Error (MAE)</p>
            <p className="font-mono text-lg font-bold text-yellow-400 tabular-nums mt-1">
              {accuracy.maeMeters !== null ? `${accuracy.maeMeters.toFixed(2)} m` : 'Not Measured'}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[11px] text-slate-400">Planar RMSE</p>
            <p className="font-mono text-lg font-bold text-white tabular-nums mt-1">
              {accuracy.rmseMeters !== null ? `${accuracy.rmseMeters.toFixed(2)} m` : 'Not Measured'}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[11px] text-slate-400">CE90 / Max Offset</p>
            <p className="font-mono text-lg font-bold text-slate-200 tabular-nums mt-1">
              {accuracy.ce90Meters !== null && accuracy.maxErrorMeters !== null
                ? `${accuracy.ce90Meters.toFixed(2)} / ${accuracy.maxErrorMeters.toFixed(2)} m`
                : '—'}
            </p>
          </div>
          <div className="p-4 col-span-2 lg:col-span-1">
            <p className="text-[11px] text-slate-400">Target Status</p>
            {!hasMeasurements ? (
              <p className="font-mono text-xs font-semibold text-amber-300 mt-1.5">
                Unmeasured (No Reference Coordinates)
              </p>
            ) : targetMet ? (
              <p className="font-mono text-xs font-semibold text-emerald-400 mt-1.5">
                ✓ Within &le; 10m Target ({accuracy.pointCount} GCPs)
              </p>
            ) : (
              <p className="font-mono text-xs font-semibold text-rose-400 mt-1.5">
                ▲ Exceeds 10m Target ({accuracy.pointCount} GCPs)
              </p>
            )}
          </div>
        </div>

        {/* Add Reference Coordinate Check Form */}
        <form
          onSubmit={handleAddReferenceCheck}
          className="p-4 border-b border-slate-800 bg-[#070D1A] flex flex-wrap items-end gap-3 text-xs"
        >
          <div>
            <label htmlFor="gcp-label-input" className="block text-slate-400 mb-1">
              Reference Point Label
            </label>
            <input
              id="gcp-label-input"
              type="text"
              maxLength={60}
              value={refLabel}
              onChange={(e) => setRefLabel(e.target.value)}
              className="px-3 py-1.5 bg-[#060B16] border border-slate-700 rounded-md text-white focus:outline-none focus:border-yellow-400 w-48"
            />
          </div>
          <div>
            <label htmlFor="gcp-lat-input" className="block text-slate-400 mb-1">
              Reference Lat
            </label>
            <input
              id="gcp-lat-input"
              type="text"
              value={refLat}
              onChange={(e) => setRefLat(e.target.value)}
              className="px-3 py-1.5 font-mono bg-[#060B16] border border-slate-700 rounded-md text-white focus:outline-none focus:border-yellow-400 w-32"
            />
          </div>
          <div>
            <label htmlFor="gcp-lng-input" className="block text-slate-400 mb-1">
              Reference Lng
            </label>
            <input
              id="gcp-lng-input"
              type="text"
              value={refLng}
              onChange={(e) => setRefLng(e.target.value)}
              className="px-3 py-1.5 font-mono bg-[#060B16] border border-slate-700 rounded-md text-white focus:outline-none focus:border-yellow-400 w-32"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 font-semibold bg-yellow-400 text-slate-950 rounded-md hover:bg-yellow-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Measure Positional Error</span>
          </button>
          {formError && (
            <span role="alert" className="text-rose-400 font-medium">
              {formError}
            </span>
          )}
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] font-mono text-slate-400 bg-[#080F1E]">
                <th className="py-3 px-5 font-medium">Control Point</th>
                <th className="py-3 px-4 font-medium">Observed Telemetry</th>
                <th className="py-3 px-4 font-medium">Reference Benchmark</th>
                <th className="py-3 px-4 font-medium">Reference Source</th>
                <th className="py-3 px-4 font-medium text-right">Positional Error</th>
                <th className="py-3 px-5 font-medium text-right">Target (&le;10m)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-xs">
              {accuracy.residuals.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No reference coordinates recorded for this mission yet. Enter a known reference
                    coordinate above to compute positional error.
                  </td>
                </tr>
              ) : (
                accuracy.residuals.map((gcp) => (
                  <tr
                    key={gcp.id}
                    tabIndex={0}
                    onClick={() => onJumpToPoint?.(gcp.referenceLat, gcp.referenceLng)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onJumpToPoint?.(gcp.referenceLat, gcp.referenceLng);
                      }
                    }}
                    className="hover:bg-slate-800/40 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-yellow-400"
                  >
                    <td className="py-3 px-5 font-medium text-white inline-flex items-center gap-2">
                      <Compass className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                      <span>{gcp.label}</span>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-300">
                      {gcp.observedLat.toFixed(5)}, {gcp.observedLng.toFixed(5)}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-emerald-400">
                      {gcp.referenceLat.toFixed(5)}, {gcp.referenceLng.toFixed(5)}
                    </td>
                    <td className="py-3 px-4 text-slate-300">{gcp.referenceSource}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-yellow-400 font-semibold">
                      {gcp.errorMeters.toFixed(2)} m
                    </td>
                    <td
                      className={`py-3 px-5 text-right font-mono ${
                        gcp.withinTolerance ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {gcp.withinTolerance ? '✓ Within Target' : '▲ Exceeds'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
