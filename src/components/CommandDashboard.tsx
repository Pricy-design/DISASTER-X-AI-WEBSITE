import { ArrowUpRight, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { SWEEP_TIMELINE_SERIES } from '../data/sampleMissions';
import { AcquisitionSource, AppView, MissionAssessment, SeverityLevel } from '../types/disaster';
import { computeDamageBreakdown, computeDashboardTotals } from '../utils/analytics';
import { SeverityText } from './StatusIndicator';

interface CommandDashboardProps {
  missions: MissionAssessment[];
  activeMissionId: string;
  onSelectMission: (missionId: string, targetView?: AppView) => void;
  onNavigate: (view: AppView) => void;
}

export function CommandDashboard({
  missions,
  activeMissionId,
  onSelectMission,
  onNavigate,
}: CommandDashboardProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'All' | SeverityLevel>('All');
  const [sourceFilter, setSourceFilter] = useState<'All' | AcquisitionSource>('All');
  const [hoveredSweepIdx, setHoveredSweepIdx] = useState<number | null>(null);
  const [hoveredMissionIdx, setHoveredMissionIdx] = useState<number | null>(null);

  const totals = useMemo(() => computeDashboardTotals(missions), [missions]);
  const damageBreakdown = useMemo(() => computeDamageBreakdown(missions), [missions]);

  const filteredMissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return missions.filter((m) => {
      const matchesSeverity = severityFilter === 'All' || m.severity === severityFilter;
      const matchesSource = sourceFilter === 'All' || m.acquisitionSource === sourceFilter;
      const matchesSearch =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.sector.toLowerCase().includes(q) ||
        m.disasterType.toLowerCase().includes(q) ||
        m.sensorPlatform.toLowerCase().includes(q);
      return matchesSeverity && matchesSource && matchesSearch;
    });
  }, [missions, searchQuery, severityFilter, sourceFilter]);

  const timelinePoints = useMemo(() => {
    const base = [...SWEEP_TIMELINE_SERIES];
    const uploaded = missions.filter((m) => !m.isSample);
    uploaded.forEach((m, idx) => {
      base.push({
        time: `U+${idx + 1}`,
        people: m.detections.filter((d) => d.objectClass === 'person').length,
        vehicles: m.detections.filter((d) => d.objectClass === 'vehicle').length,
        buildings: m.detections.filter((d) => d.objectClass === 'building').length,
        severityIndex: m.severityIndex,
      });
    });
    return base;
  }, [missions]);

  const barChartMax = useMemo(() => {
    let maxVal = 1;
    for (const m of missions) {
      const p = m.detections.filter((d) => d.objectClass === 'person').length;
      const v = m.detections.filter((d) => d.objectClass === 'vehicle').length;
      const b = m.detections.filter((d) => d.objectClass === 'building').length;
      maxVal = Math.max(maxVal, p, v, b);
    }
    return maxVal;
  }, [missions]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs text-yellow-400">
            Command Overview · Multi-Source UAV &amp; Satellite Telemetry (Simulated)
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
            Disaster Assessment Dashboard
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('analysis')}
            className="px-4 py-2 text-xs font-semibold bg-yellow-400 text-slate-950 rounded-md hover:bg-yellow-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400 focus-visible:outline-offset-2"
          >
            Analyze Drone Media
          </button>
          <button
            type="button"
            onClick={() => onNavigate('agents')}
            className="px-4 py-2 text-xs font-medium text-slate-100 border border-slate-700 bg-[#0F172A] rounded-md hover:border-yellow-400/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400 focus-visible:outline-offset-2"
          >
            Open Agent Planner
          </button>
        </div>
      </div>

      {/* 5-Metric Command KPI Strip */}
      <section
        aria-label="Disaster summary metrics"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 border border-slate-800 bg-[#0B1324] rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-800"
      >
        <div className="p-5">
          <p className="text-xs text-slate-400">Total People Detected</p>
          <p className="mt-2 font-mono text-3xl font-bold text-yellow-400 tabular-nums">
            {totals.people}
          </p>
          <p className="mt-1 font-mono text-xs text-slate-400">Across {missions.length} sweeps</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-400">Total Vehicles Detected</p>
          <p className="mt-2 font-mono text-3xl font-bold text-white tabular-nums">
            {totals.vehicles}
          </p>
          <p className="mt-1 font-mono text-xs text-sky-400">Emergency &amp; stranded</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-400">Total Buildings Detected</p>
          <p className="mt-2 font-mono text-3xl font-bold text-white tabular-nums">
            {totals.buildings}
          </p>
          <p className="mt-1 font-mono text-xs text-slate-400">Footprints evaluated</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-400">Estimated Affected Area</p>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono text-3xl font-bold text-white tabular-nums">
              {totals.area.toFixed(2)}
            </span>
            <span className="font-mono text-xs text-slate-400">km²</span>
          </div>
          <p className="mt-1 font-mono text-xs text-slate-400">Combined zone polygons</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-400">Disaster Severity Indicator</p>
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <SeverityText level={totals.overallSeverity} />
            <span className="font-mono text-sm font-semibold text-white tabular-nums">
              {totals.maxSeverityScore}/100
            </span>
          </div>
          <div
            className="mt-3 h-1.5 w-full bg-slate-800 rounded-full overflow-hidden"
            role="progressbar"
            aria-label="Peak disaster severity index"
            aria-valuenow={totals.maxSeverityScore}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full bg-yellow-400 transition-all duration-300"
              style={{ width: `${totals.maxSeverityScore}%` }}
            />
          </div>
        </div>
      </section>

      {/* Analytics Charts Grid */}
      <section aria-label="Detection analytics charts" className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 border border-slate-800 bg-[#0B1324] rounded-lg p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Detections by Sector &amp; Object Class
              </h2>
              <p className="text-xs text-slate-400">
                Comparison of people, vehicle, and structure counts across UAV and satellite passes
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-mono">
              <span className="inline-flex items-center gap-1.5 text-slate-300">
                <span className="w-2.5 h-2.5 bg-yellow-400 inline-block" aria-hidden="true" />
                People
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-300">
                <span className="w-2.5 h-2.5 bg-sky-400 inline-block" aria-hidden="true" />
                Vehicles
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-300">
                <span className="w-2.5 h-2.5 bg-rose-400 inline-block" aria-hidden="true" />
                Buildings
              </span>
            </div>
          </div>

          <div className="space-y-4">
            {missions.map((m, idx) => {
              const p = m.detections.filter((d) => d.objectClass === 'person').length;
              const v = m.detections.filter((d) => d.objectClass === 'vehicle').length;
              const b = m.detections.filter((d) => d.objectClass === 'building').length;
              const isHovered = hoveredMissionIdx === idx;
              return (
                <div
                  key={m.id}
                  onMouseEnter={() => setHoveredMissionIdx(idx)}
                  onMouseLeave={() => setHoveredMissionIdx(null)}
                  className={`p-3 rounded-md border transition-colors ${
                    isHovered
                      ? 'border-slate-700 bg-[#0F1930]'
                      : 'border-slate-800/60 bg-[#081020]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 text-xs mb-2">
                    <span className="font-medium text-white truncate">
                      {m.name}{' '}
                      <span className="font-mono text-[11px] text-slate-400">
                        ({m.acquisitionSource})
                      </span>
                    </span>
                    <span className="font-mono text-slate-400 tabular-nums shrink-0">
                      P:{p} · V:{v} · B:{b}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="h-2.5 bg-slate-900 rounded-sm overflow-hidden">
                      <div
                        className="h-full bg-yellow-400"
                        style={{ width: `${(p / barChartMax) * 100}%` }}
                      />
                    </div>
                    <div className="h-2.5 bg-slate-900 rounded-sm overflow-hidden">
                      <div
                        className="h-full bg-sky-400"
                        style={{ width: `${(v / barChartMax) * 100}%` }}
                      />
                    </div>
                    <div className="h-2.5 bg-slate-900 rounded-sm overflow-hidden">
                      <div
                        className="h-full bg-rose-400"
                        style={{ width: `${(b / barChartMax) * 100}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 border border-slate-800 bg-[#0B1324] rounded-lg p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="font-display text-base font-semibold text-white">
                  Severity Trend Across Sweeps
                </h2>
                <p className="text-xs text-slate-400">
                  Hover points to inspect sweep severity &amp; object totals
                </p>
              </div>
              {hoveredSweepIdx !== null && timelinePoints[hoveredSweepIdx] && (
                <div className="font-mono text-xs text-yellow-400 tabular-nums text-right">
                  {timelinePoints[hoveredSweepIdx].time} ·{' '}
                  {timelinePoints[hoveredSweepIdx].severityIndex}/100
                </div>
              )}
            </div>

            <div className="relative h-48 w-full">
              <svg
                viewBox="0 0 360 150"
                className="w-full h-full overflow-visible"
                role="img"
                aria-label="Line chart of disaster severity index across sequential survey sweeps"
              >
                {[25, 50, 75, 100].map((val) => {
                  const y = 125 - (val / 100) * 105;
                  return (
                    <g key={val}>
                      <line
                        x1="28"
                        y1={y}
                        x2="348"
                        y2={y}
                        stroke="#1e293b"
                        strokeDasharray="3 3"
                      />
                      <text
                        x="22"
                        y={y + 3}
                        textAnchor="end"
                        className="fill-slate-500 font-mono text-[9px]"
                      >
                        {val}
                      </text>
                    </g>
                  );
                })}

                {(() => {
                  const coords = timelinePoints.map((pt, i) => {
                    const x =
                      timelinePoints.length === 1
                        ? 188
                        : 36 + (i / (timelinePoints.length - 1)) * 304;
                    const y = 125 - (pt.severityIndex / 100) * 105;
                    return { x, y, pt };
                  });
                  const pathD = coords
                    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`)
                    .join(' ');
                  const areaD = `${pathD} L ${coords[coords.length - 1].x} 125 L ${coords[0].x} 125 Z`;

                  return (
                    <>
                      <path d={areaD} fill="rgba(250, 204, 21, 0.10)" />
                      <path
                        d={pathD}
                        fill="none"
                        stroke="#FACC15"
                        strokeWidth="2"
                        strokeLinejoin="round"
                      />
                      {coords.map((c, idx) => (
                        <g key={c.pt.time}>
                          <circle
                            cx={c.x}
                            cy={c.y}
                            r={hoveredSweepIdx === idx ? 5 : 3.5}
                            fill={hoveredSweepIdx === idx ? '#FACC15' : '#0B1324'}
                            stroke="#FACC15"
                            strokeWidth="2"
                            className="cursor-pointer"
                            onMouseEnter={() => setHoveredSweepIdx(idx)}
                            onMouseLeave={() => setHoveredSweepIdx(null)}
                          />
                          <text
                            x={c.x}
                            y="142"
                            textAnchor="middle"
                            className="fill-slate-400 font-mono text-[9px]"
                          >
                            {c.pt.time}
                          </text>
                        </g>
                      ))}
                    </>
                  );
                })()}
              </svg>
            </div>
          </div>

          <div className="pt-4 mt-4 border-t border-slate-800">
            <p className="text-xs font-medium text-slate-300 mb-2.5">
              Classification Distribution (All Objects)
            </p>
            <div className="space-y-1.5">
              {damageBreakdown.map((item) => (
                <div key={item.label} className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">{item.label}</span>
                  <span className="font-mono text-slate-200 tabular-nums">
                    {item.count} ({item.pct}%)
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Recent Assessment History Table */}
      <section
        aria-label="Recent assessment history"
        className="border border-slate-800 bg-[#0B1324] rounded-lg overflow-hidden"
      >
        <div className="p-5 border-b border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Recent Assessment History
            </h2>
            <p className="text-xs text-slate-400">
              Filter by acquisition source (UAV vs. Satellite), severity, or sector keyword
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <label htmlFor="dashboard-mission-search" className="sr-only">
                Search assessments
              </label>
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                id="dashboard-mission-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search mission or sector..."
                className="pl-8 pr-3 py-1.5 text-xs bg-[#060B16] border border-slate-700 rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-yellow-400 w-52"
              />
            </div>

            <div>
              <label htmlFor="dashboard-source-filter" className="sr-only">
                Filter by acquisition source
              </label>
              <select
                id="dashboard-source-filter"
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value as 'All' | AcquisitionSource)}
                className="px-2.5 py-1.5 text-xs bg-[#060B16] border border-slate-700 rounded-md text-slate-200 focus:outline-none focus:border-yellow-400"
              >
                <option value="All">All Sources</option>
                <option value="UAV Optical">UAV Optical</option>
                <option value="UAV Thermal/EO">UAV Thermal/EO</option>
                <option value="Satellite Multispectral">Satellite Multispectral</option>
                <option value="User Upload">User Upload</option>
              </select>
            </div>

            <div
              className="flex items-center gap-1 p-1 bg-[#060B16] border border-slate-800 rounded-md"
              role="group"
              aria-label="Filter by severity"
            >
              {(['All', 'Critical', 'Severe', 'Moderate'] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  aria-pressed={severityFilter === lvl}
                  onClick={() => setSeverityFilter(lvl)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400 ${
                    severityFilter === lvl
                      ? 'bg-yellow-400 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] font-mono text-slate-400 bg-[#080F1E]">
                <th className="py-3 px-5 font-medium">Mission &amp; Sector</th>
                <th className="py-3 px-4 font-medium">Source / Sensor</th>
                <th className="py-3 px-4 font-medium">Hazard</th>
                <th className="py-3 px-4 font-medium text-right">People</th>
                <th className="py-3 px-4 font-medium text-right">Vehicles</th>
                <th className="py-3 px-4 font-medium text-right">Buildings</th>
                <th className="py-3 px-4 font-medium text-right">Area</th>
                <th className="py-3 px-4 font-medium">Severity</th>
                <th className="py-3 px-5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-xs">
              {filteredMissions.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    No assessment records match your current search or filter criteria.
                  </td>
                </tr>
              ) : (
                filteredMissions.map((m) => {
                  const p = m.detections.filter((d) => d.objectClass === 'person').length;
                  const v = m.detections.filter((d) => d.objectClass === 'vehicle').length;
                  const b = m.detections.filter((d) => d.objectClass === 'building').length;
                  const isActive = m.id === activeMissionId;

                  return (
                    <tr
                      key={m.id}
                      className={`transition-colors ${
                        isActive ? 'bg-yellow-400/[0.06]' : 'hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-3.5 px-5">
                        <p className="font-medium text-white">{m.name}</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {m.sector} · {m.isSample ? 'Sample' : 'User Upload'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="text-slate-200 whitespace-nowrap">{m.acquisitionSource}</p>
                        <p className="font-mono text-[11px] text-slate-400 whitespace-nowrap">
                          {m.spatialResolutionMeters} m GSD
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-slate-300 whitespace-nowrap">
                        {m.disasterType}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-yellow-400 font-semibold">
                        {p}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-200">
                        {v}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-200">
                        {b}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-300 whitespace-nowrap">
                        {m.affectedAreaSqKm.toFixed(2)} km²
                      </td>
                      <td className="py-3.5 px-4">
                        <SeverityText level={m.severity} />
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => onSelectMission(m.id, 'analysis')}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-yellow-400 hover:text-yellow-300 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400 rounded"
                        >
                          <span>Inspect</span>
                          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
