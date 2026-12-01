import { Columns2, SlidersHorizontal, Upload, X } from 'lucide-react';
import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import { MissionAssessment } from '../types/disaster';
import { computeTemporalDelta } from '../utils/analytics';
import { validateMediaFile } from '../utils/validation';
import { MissionSelectorBar } from './MissionSelectorBar';

interface BeforeAfterComparisonProps {
  missions: MissionAssessment[];
  activeMission: MissionAssessment;
  onSelectMission: (missionId: string) => void;
  embedded?: boolean;
}

export function BeforeAfterComparison({
  missions,
  activeMission,
  onSelectMission,
  embedded = false,
}: BeforeAfterComparisonProps) {
  const beforeInputRef = useRef<HTMLInputElement | null>(null);
  const createdUrlsRef = useRef<Set<string>>(new Set());

  const [viewMode, setViewMode] = useState<'wipe' | 'side-by-side'>('wipe');
  const [splitPercent, setSplitPercent] = useState(50);
  const [customBeforeUrls, setCustomBeforeUrls] = useState<Record<string, string>>({});
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    const urls = createdUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const customBeforeUrl = customBeforeUrls[activeMission.id];
  const temporalDelta = useMemo(() => computeTemporalDelta(activeMission), [activeMission]);

  const handleBeforeImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);

    const validation = validateMediaFile(file);
    if (!validation.valid || validation.mediaType !== 'image') {
      setUploadError(
        validation.error || 'Please upload a valid JPG, PNG, or WebP pre-disaster image.'
      );
      if (beforeInputRef.current) beforeInputRef.current.value = '';
      return;
    }

    const oldUrl = customBeforeUrls[activeMission.id];
    if (oldUrl) {
      URL.revokeObjectURL(oldUrl);
      createdUrlsRef.current.delete(oldUrl);
    }

    const newUrl = URL.createObjectURL(file);
    createdUrlsRef.current.add(newUrl);
    setCustomBeforeUrls((prev) => ({ ...prev, [activeMission.id]: newUrl }));
  };

  const clearCustomBefore = () => {
    const oldUrl = customBeforeUrls[activeMission.id];
    if (oldUrl) {
      URL.revokeObjectURL(oldUrl);
      createdUrlsRef.current.delete(oldUrl);
    }
    setCustomBeforeUrls((prev) => {
      const next = { ...prev };
      delete next[activeMission.id];
      return next;
    });
    if (beforeInputRef.current) beforeInputRef.current.value = '';
  };

  const beforeLabel = customBeforeUrl
    ? 'T0: User-Uploaded Pre-Disaster Image'
    : `T0: ${activeMission.temporalBaseline.baselineLabel} (Simulated Overlay)`;

  return (
    <div className="space-y-6">
      {!embedded && (
        <>
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div>
              <p className="font-mono text-xs text-yellow-400">
                Multi-Temporal Imagery · {activeMission.acquisitionSource}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
                Before &amp; After Disaster Imagery Comparison
              </h1>
            </div>

            <div className="flex items-center gap-2" role="group" aria-label="Comparison layout mode">
              <button
                type="button"
                aria-pressed={viewMode === 'wipe'}
                onClick={() => setViewMode('wipe')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400 ${
                  viewMode === 'wipe'
                    ? 'bg-yellow-400 text-slate-950 border-yellow-400 font-semibold'
                    : 'bg-[#0B1324] text-slate-300 border-slate-800 hover:border-slate-600'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Split Wipe</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'side-by-side'}
                onClick={() => setViewMode('side-by-side')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400 ${
                  viewMode === 'side-by-side'
                    ? 'bg-yellow-400 text-slate-950 border-yellow-400 font-semibold'
                    : 'bg-[#0B1324] text-slate-300 border-slate-800 hover:border-slate-600'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Side by Side</span>
              </button>
            </div>
          </div>

          <MissionSelectorBar
            label="Compare Mission:"
            missions={missions}
            activeMissionId={activeMission.id}
            onSelect={onSelectMission}
          />
        </>
      )}

      <section
        aria-label="Before and after disaster imagery comparison"
        className="border border-slate-800 bg-[#0B1324] rounded-lg overflow-hidden"
      >
        <div className="p-5 border-b border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <SlidersHorizontal className="w-4 h-4 text-yellow-400 shrink-0 mt-1" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Before / After Imagery Inspector
              </h2>
              <p className="text-xs text-slate-400">
                {customBeforeUrl
                  ? 'Comparing user-supplied T0 pre-disaster image against T1 post-disaster capture.'
                  : `${activeMission.temporalBaseline.baselineLabel} (${activeMission.temporalBaseline.baselineSource}) vs. ${activeMission.acquisitionSource} · Simulated baseline overlay`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {viewMode === 'wipe' && (
              <div className="flex items-center gap-2.5 text-xs">
                <label htmlFor="before-after-wipe-slider" className="text-slate-400 whitespace-nowrap">
                  Wipe ({splitPercent}%)
                </label>
                <input
                  id="before-after-wipe-slider"
                  type="range"
                  min={10}
                  max={90}
                  value={splitPercent}
                  onChange={(e) => setSplitPercent(Number(e.target.value))}
                  className="w-36 accent-yellow-400 cursor-pointer"
                />
              </div>
            )}

            <label
              htmlFor="custom-before-image-input"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-700 bg-[#060B16] text-slate-100 rounded-md hover:border-yellow-400/60 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-yellow-400" aria-hidden="true" />
              <span>{customBeforeUrl ? 'Replace Before Image' : 'Upload Before Image'}</span>
              <input
                id="custom-before-image-input"
                ref={beforeInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleBeforeImageUpload}
                className="sr-only"
              />
            </label>

            {customBeforeUrl && (
              <button
                type="button"
                onClick={clearCustomBefore}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-slate-300 border border-slate-700 rounded-md hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {uploadError && (
          <p role="alert" className="px-5 py-2.5 text-xs text-rose-400 bg-rose-950/20 border-b border-slate-800">
            {uploadError}
          </p>
        )}

        <div className="grid grid-cols-1 xl:grid-cols-12">
          <div className="xl:col-span-8 p-4 bg-[#060B16]">
            {activeMission.mediaType !== 'image' ? (
              <div className="aspect-video w-full rounded border border-slate-800 bg-black flex items-center justify-center text-xs font-mono text-slate-400 p-6 text-center">
                Split-wipe comparison applies to still aerial imagery. Select a still mission or
                upload a before/after image pair.
              </div>
            ) : viewMode === 'wipe' ? (
              <div className="relative aspect-video w-full overflow-hidden rounded border border-slate-800 bg-black">
                <img
                  src={activeMission.mediaUrl}
                  alt={`After-disaster T1 imagery for ${activeMission.name}`}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  className="w-full h-full object-cover"
                />

                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
                >
                  <img
                    src={customBeforeUrl || activeMission.mediaUrl}
                    alt={`Before-disaster T0 imagery for ${activeMission.name}`}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className={`w-full h-full object-cover ${
                      customBeforeUrl ? '' : 'grayscale contrast-75 brightness-110'
                    }`}
                  />
                  {!customBeforeUrl && <div className="absolute inset-0 bg-sky-950/35" />}
                </div>

                <div
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 w-0.5 bg-yellow-400 pointer-events-none"
                  style={{ left: `${splitPercent}%` }}
                />

                <div className="absolute top-3 left-3 px-2.5 py-1 rounded bg-[#060B16]/85 border border-slate-700 font-mono text-[11px] text-sky-300">
                  {beforeLabel}
                </div>
                <div className="absolute top-3 right-3 px-2.5 py-1 rounded bg-[#060B16]/85 border border-slate-700 font-mono text-[11px] text-yellow-400">
                  T1: Post-Event ({activeMission.acquisitionSource})
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="relative aspect-video overflow-hidden rounded border border-slate-800 bg-black">
                  <img
                    src={customBeforeUrl || activeMission.mediaUrl}
                    alt={`Before-disaster T0 imagery for ${activeMission.name}`}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className={`w-full h-full object-cover ${
                      customBeforeUrl ? '' : 'grayscale contrast-75 brightness-110'
                    }`}
                  />
                  {!customBeforeUrl && <div className="absolute inset-0 bg-sky-950/35" />}
                  <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-[#060B16]/85 border border-slate-700 font-mono text-[10px] text-sky-300">
                    {beforeLabel}
                  </div>
                </div>

                <div className="relative aspect-video overflow-hidden rounded border border-slate-800 bg-black">
                  <img
                    src={activeMission.mediaUrl}
                    alt={`After-disaster T1 imagery for ${activeMission.name}`}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-[#060B16]/85 border border-slate-700 font-mono text-[10px] text-yellow-400">
                    T1: Post-Event ({activeMission.acquisitionSource})
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="xl:col-span-4 p-5 border-t xl:border-t-0 xl:border-l border-slate-800 space-y-4 text-xs">
            <div>
              <p className="font-mono text-[11px] text-yellow-400">Temporal Change Analysis</p>
              <p className="text-slate-300 mt-1.5 leading-relaxed">
                {activeMission.temporalBaseline.changeNotes}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="p-3 rounded bg-[#070D1A] border border-slate-800">
                <p className="text-slate-400">Affected Area Delta</p>
                <p className="font-mono text-lg font-bold text-yellow-400 tabular-nums mt-0.5">
                  +{temporalDelta.areaDeltaSqKm.toFixed(2)} km²
                </p>
              </div>
              <div className="p-3 rounded bg-[#070D1A] border border-slate-800">
                <p className="text-slate-400">Damaged Structures</p>
                <p className="font-mono text-lg font-bold text-rose-400 tabular-nums mt-0.5">
                  +{temporalDelta.damagedStructuresDelta}
                </p>
              </div>
              <div className="p-3 rounded bg-[#070D1A] border border-slate-800">
                <p className="text-slate-400">Sweep Interval</p>
                <p className="font-mono text-lg font-bold text-white tabular-nums mt-0.5">
                  {temporalDelta.hoursElapsed} h
                </p>
              </div>
              <div className="p-3 rounded bg-[#070D1A] border border-slate-800">
                <p className="text-slate-400">T0 Corridors Open</p>
                <p className="font-mono text-lg font-bold text-emerald-400 tabular-nums mt-0.5">
                  {activeMission.temporalBaseline.baselinePassableCorridors}
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800 text-[11px] text-slate-400 space-y-1">
              <p className="font-semibold text-slate-200">Timestamp Provenance</p>
              <p className="font-mono">
                T0 Baseline: {new Date(activeMission.temporalBaseline.baselineCapturedAt).toUTCString()}
              </p>
              <p className="font-mono">
                T1 Post-Event: {new Date(activeMission.capturedAt).toUTCString()}
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
