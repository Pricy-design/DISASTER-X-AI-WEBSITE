import { Download, FileJson, FileSpreadsheet, FileText, ImageDown } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AFFECTED_ZONES } from '../data/sampleMissions';
import {
  buildCollaborativeAgentPlan,
  createAffectedZoneForMission,
} from '../services/inferenceAdapter';
import { CollaborativePlan, MissionAssessment } from '../types/disaster';
import { renderAnnotatedCanvas, triggerCanvasPngDownload } from '../utils/canvasAnnotator';
import {
  downloadDetectionsCsv,
  downloadGeoJson,
  downloadSummaryReport,
  generateDetectionsCsvString,
  generateGeoJsonObject,
} from '../utils/exportUtils';
import { MissionSelectorBar } from './MissionSelectorBar';
import { CoordinateSourceText, SeverityText } from './StatusIndicator';

interface ReportGenerationViewProps {
  missions: MissionAssessment[];
  activeMission: MissionAssessment;
  latestPlan: CollaborativePlan | null;
  onSelectMission: (missionId: string) => void;
}

export function ReportGenerationView({
  missions,
  activeMission,
  latestPlan,
  onSelectMission,
}: ReportGenerationViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [previewTab, setPreviewTab] = useState<'summary' | 'csv' | 'geojson'>('summary');
  const [canvasReady, setCanvasReady] = useState(false);

  const activePlan = useMemo(() => {
    if (latestPlan && latestPlan.missionId === activeMission.id) return latestPlan;
    return buildCollaborativeAgentPlan(activeMission);
  }, [latestPlan, activeMission]);

  const allZones = useMemo(() => {
    const customZones = missions
      .filter((m) => !m.isSample || m.id.startsWith('msn-navic-'))
      .map((m) => createAffectedZoneForMission(m));
    return [...AFFECTED_ZONES, ...customZones];
  }, [missions]);

  const csvPreview = useMemo(
    () => generateDetectionsCsvString(activeMission, activeMission.detections),
    [activeMission]
  );

  const geoJsonPreview = useMemo(
    () =>
      JSON.stringify(
        generateGeoJsonObject(activeMission, activeMission.detections, allZones),
        null,
        2
      ),
    [activeMission, allZones]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setCanvasReady(false);
    return renderAnnotatedCanvas(canvas, activeMission, activeMission.detections, () =>
      setCanvasReady(true)
    );
  }, [activeMission]);

  const handleDownloadAnnotatedPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    triggerCanvasPngDownload(canvas, `disaster-x_${activeMission.id}_annotated.png`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs text-yellow-400">
            Command Deliverables · Open GIS &amp; Tabular Exports
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
            Report Generation &amp; Data Export
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => downloadDetectionsCsv(activeMission, activeMission.detections)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-yellow-400 text-slate-950 rounded-md hover:bg-yellow-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download CSV</span>
          </button>

          <button
            type="button"
            onClick={() =>
              downloadGeoJson(activeMission, activeMission.detections, allZones)
            }
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-100 border border-slate-700 bg-[#0F172A] rounded-md hover:border-yellow-400/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
          >
            <FileJson className="w-3.5 h-3.5 text-yellow-400" aria-hidden="true" />
            <span>Export GeoJSON</span>
          </button>

          <button
            type="button"
            onClick={() => downloadSummaryReport(activeMission, activePlan)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-100 border border-slate-700 bg-[#0F172A] rounded-md hover:border-yellow-400/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
          >
            <FileText className="w-3.5 h-3.5 text-yellow-400" aria-hidden="true" />
            <span>Download Report (.md)</span>
          </button>
        </div>
      </div>

      <MissionSelectorBar
        label="Report Target:"
        missions={missions}
        activeMissionId={activeMission.id}
        onSelect={onSelectMission}
      />

      {/* Annotated Media Preview + Mission Summary */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section
          aria-label="Annotated media preview"
          className="xl:col-span-7 border border-slate-800 bg-[#0B1324] rounded-lg overflow-hidden"
        >
          <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-white">
                Annotated Media Preview
              </h2>
              <p className="text-[11px] text-slate-400">
                Composited detection boxes, confidence labels, and coordinate stamp
              </p>
            </div>
            <button
              type="button"
              disabled={!canvasReady}
              onClick={handleDownloadAnnotatedPng}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-700 bg-[#060B16] text-slate-100 rounded hover:border-yellow-400/60 disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
            >
              <ImageDown className="w-3.5 h-3.5 text-yellow-400" aria-hidden="true" />
              <span>Save PNG</span>
            </button>
          </div>

          <div className="bg-black p-2">
            <canvas
              ref={canvasRef}
              aria-label={`Annotated aerial preview for ${activeMission.name}`}
              className="w-full h-auto rounded border border-slate-800"
            />
          </div>
        </section>

        <section
          aria-label="Assessment executive summary"
          className="xl:col-span-5 border border-slate-800 bg-[#0B1324] rounded-lg p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-white">
              Assessment Summary
            </h2>
            <SeverityText level={activeMission.severity} />
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">{activePlan.executiveBrief}</p>

          <div className="grid grid-cols-2 gap-3 text-xs pt-2">
            <div className="p-3 rounded bg-[#070D1A] border border-slate-800">
              <p className="text-slate-400">Acquisition Source</p>
              <p className="font-mono text-white mt-1">{activeMission.acquisitionSource}</p>
            </div>
            <div className="p-3 rounded bg-[#070D1A] border border-slate-800">
              <p className="text-slate-400">Affected Footprint</p>
              <p className="font-mono text-white mt-1 tabular-nums">
                {activeMission.affectedAreaSqKm.toFixed(2)} km²
              </p>
            </div>
            <div className="p-3 rounded bg-[#070D1A] border border-slate-800">
              <p className="text-slate-400">Indexed Records</p>
              <p className="font-mono text-yellow-400 font-semibold mt-1 tabular-nums">
                {activeMission.detections.length} objects
              </p>
            </div>
            <div className="p-3 rounded bg-[#070D1A] border border-slate-800">
              <p className="text-slate-400">Inference Mode</p>
              <p className="font-mono text-slate-200 mt-1">Simulated Demo</p>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-800 space-y-2">
            <p className="text-xs font-semibold text-white">Top Response Directives</p>
            {activePlan.priorities.map((p) => (
              <div key={p.id} className="text-xs text-slate-300 flex items-start gap-2">
                <span className="font-mono text-yellow-400 shrink-0">{p.priority.split(' ')[0]}</span>
                <span>{p.actionTitle}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Live Preview Inspector */}
      <section
        aria-label="Export payload inspector"
        className="border border-slate-800 bg-[#0B1324] rounded-lg overflow-hidden"
      >
        <div className="px-5 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-[#080F1E]">
          <div
            className="flex items-center gap-1 p-1 bg-[#060B16] border border-slate-800 rounded-md"
            role="tablist"
            aria-label="Export payload tabs"
          >
            {(
              [
                { id: 'summary', label: 'Detection Records' },
                { id: 'csv', label: 'CSV Payload' },
                { id: 'geojson', label: 'GeoJSON Payload' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={previewTab === tab.id}
                onClick={() => setPreviewTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400 ${
                  previewTab === tab.id
                    ? 'bg-yellow-400 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              previewTab === 'geojson'
                ? downloadGeoJson(activeMission, activeMission.detections, allZones)
                : downloadDetectionsCsv(activeMission, activeMission.detections)
            }
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-yellow-400 hover:text-yellow-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400 rounded"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download {previewTab === 'geojson' ? 'GeoJSON' : 'CSV'}</span>
          </button>
        </div>

        {previewTab === 'summary' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] font-mono text-slate-400">
                  <th className="py-3 px-5 font-medium">Class</th>
                  <th className="py-3 px-4 font-medium">Label</th>
                  <th className="py-3 px-4 font-medium text-right">Confidence</th>
                  <th className="py-3 px-4 font-medium">Coordinates</th>
                  <th className="py-3 px-4 font-medium">Timestamp</th>
                  <th className="py-3 px-5 font-medium">Provenance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-xs">
                {activeMission.detections.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-800/40">
                    <td className="py-2.5 px-5 font-mono uppercase text-yellow-400">
                      {d.objectClass}
                    </td>
                    <td className="py-2.5 px-4 text-white">{d.subLabel}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-200">
                      {(d.confidence * 100).toFixed(0)}%
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-300">
                      {d.lat.toFixed(5)}, {d.lng.toFixed(5)}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-400">
                      {d.timestamp}
                    </td>
                    <td className="py-2.5 px-5">
                      <CoordinateSourceText source={d.coordinateSource} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {previewTab === 'csv' && (
          <pre className="p-5 text-xs font-mono text-slate-300 overflow-x-auto max-h-96 leading-relaxed bg-[#060B16]">
            {csvPreview}
          </pre>
        )}

        {previewTab === 'geojson' && (
          <pre className="p-5 text-xs font-mono text-slate-300 overflow-x-auto max-h-96 leading-relaxed bg-[#060B16]">
            {geoJsonPreview}
          </pre>
        )}
      </section>
    </div>
  );
}
