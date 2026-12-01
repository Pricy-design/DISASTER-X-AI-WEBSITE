import { useMemo, useState } from 'react';
import { DamageCategory, MissionAssessment } from '../types/disaster';
import { BeforeAfterComparison } from './BeforeAfterComparison';
import { MissionSelectorBar } from './MissionSelectorBar';
import { CoordinateSourceText, DamageCategoryText, SeverityText } from './StatusIndicator';

interface DamageAssessmentViewProps {
  missions: MissionAssessment[];
  activeMission: MissionAssessment;
  onSelectMission: (missionId: string) => void;
}

const CATEGORIES: Array<'All' | DamageCategory> = [
  'All',
  'Collapsed Structure',
  'Flooded Zone',
  'Thermal Burn Scar',
  'Partially Damaged',
  'Intact / Operational',
];

export function DamageAssessmentView({
  missions,
  activeMission,
  onSelectMission,
}: DamageAssessmentViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<'All' | DamageCategory>('All');
  const [scopeAllMissions, setScopeAllMissions] = useState(false);

  const scopedDetections = useMemo(() => {
    const sourceMissions = scopeAllMissions ? missions : [activeMission];
    return sourceMissions.flatMap((m) =>
      m.detections.map((d) => ({
        ...d,
        missionName: m.name,
      }))
    );
  }, [missions, activeMission, scopeAllMissions]);

  const categoryCounts = useMemo(() => {
    const counts: Record<DamageCategory, number> = {
      'Collapsed Structure': 0,
      'Flooded Zone': 0,
      'Thermal Burn Scar': 0,
      'Partially Damaged': 0,
      'Intact / Operational': 0,
    };
    scopedDetections.forEach((d) => {
      counts[d.damageState] = (counts[d.damageState] || 0) + 1;
    });
    return counts;
  }, [scopedDetections]);

  const filteredItems = useMemo(() => {
    return scopedDetections.filter(
      (d) => categoryFilter === 'All' || d.damageState === categoryFilter
    );
  }, [scopedDetections, categoryFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs text-yellow-400">
            Structural &amp; Multi-Temporal Triage · Simulated Evidence Analysis
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
            AI Damage Assessment &amp; Temporal Change
          </h1>
        </div>

        <div className="flex items-center gap-2" role="group" aria-label="Assessment scope">
          <button
            type="button"
            aria-pressed={!scopeAllMissions}
            onClick={() => setScopeAllMissions(false)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400 ${
              !scopeAllMissions
                ? 'bg-yellow-400 text-slate-950 border-yellow-400 font-semibold'
                : 'bg-[#0B1324] text-slate-300 border-slate-800'
            }`}
          >
            Selected Mission
          </button>
          <button
            type="button"
            aria-pressed={scopeAllMissions}
            onClick={() => setScopeAllMissions(true)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400 ${
              scopeAllMissions
                ? 'bg-yellow-400 text-slate-950 border-yellow-400 font-semibold'
                : 'bg-[#0B1324] text-slate-300 border-slate-800'
            }`}
          >
            All Sectors ({missions.length})
          </button>
        </div>
      </div>

      {!scopeAllMissions && (
        <MissionSelectorBar
          label="Inspect Sector:"
          missions={missions}
          activeMissionId={activeMission.id}
          onSelect={onSelectMission}
        />
      )}

      {/* Active Sector Summary Panel */}
      <section
        aria-label="Damage summary"
        className="border border-slate-800 bg-[#0B1324] rounded-lg p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
      >
        <div className="lg:col-span-8 space-y-2">
          <div className="flex flex-wrap items-center gap-4">
            <h2 className="font-display text-xl font-semibold text-white">
              {scopeAllMissions ? 'Multi-Sector Combined Assessment' : activeMission.name}
            </h2>
            {!scopeAllMissions && <SeverityText level={activeMission.severity} />}
          </div>
          <p className="text-sm text-slate-300 leading-relaxed">
            {scopeAllMissions
              ? 'Aggregated damage taxonomy across coastal flooding, urban seismic collapse, and hillside wildfire sectors.'
              : activeMission.summary}
          </p>
          <p className="font-mono text-xs text-slate-400">
            GNSS Georeferencing: {activeMission.gnss.systemName ?? 'Standard GNSS'} (
            {activeMission.gnss.dataOrigin ?? activeMission.gnss.provenance}) · Damage
            categorizations and confidence values represent simulated demonstration outputs.
          </p>
        </div>

        <div className="lg:col-span-4 grid grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-md border border-slate-800 bg-[#070D1A]">
            <p className="text-slate-400">High-Risk Objects</p>
            <p className="font-mono text-2xl font-bold text-rose-400 tabular-nums mt-1">
              {categoryCounts['Collapsed Structure'] +
                categoryCounts['Thermal Burn Scar'] +
                categoryCounts['Flooded Zone']}
            </p>
          </div>
          <div className="p-3.5 rounded-md border border-slate-800 bg-[#070D1A]">
            <p className="text-slate-400">Affected Footprint</p>
            <p className="font-mono text-2xl font-bold text-white tabular-nums mt-1">
              {(scopeAllMissions
                ? missions.reduce((s, m) => s + m.affectedAreaSqKm, 0)
                : activeMission.affectedAreaSqKm
              ).toFixed(2)}{' '}
              <span className="text-xs text-slate-400 font-normal">km²</span>
            </p>
          </div>
        </div>
      </section>

      {/* Reusable Before / After Comparison Module */}
      <BeforeAfterComparison
        missions={missions}
        activeMission={activeMission}
        onSelectMission={onSelectMission}
        embedded
      />

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by damage state">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            aria-pressed={categoryFilter === cat}
            onClick={() => setCategoryFilter(cat)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400 ${
              categoryFilter === cat
                ? 'bg-yellow-400 text-slate-950 border-yellow-400 font-semibold'
                : 'bg-[#0B1324] text-slate-300 border-slate-800 hover:border-slate-600'
            }`}
          >
            {cat}
            {cat !== 'All' && (
              <span className="ml-1.5 font-mono opacity-80">({categoryCounts[cat]})</span>
            )}
          </button>
        ))}
      </div>

      {/* Evidence & Confidence Cards */}
      <section
        aria-label="Damage evidence cards"
        className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5"
      >
        {filteredItems.length === 0 ? (
          <div className="md:col-span-2 xl:col-span-3 p-10 text-center border border-slate-800 bg-[#0B1324] rounded-lg text-sm text-slate-400">
            No objects fall under the selected damage category in this sector.
          </div>
        ) : (
          filteredItems.map((item) => (
            <article
              key={item.id}
              className="border border-slate-800 bg-[#0B1324] rounded-lg p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-[11px] text-slate-400 uppercase">
                      {item.objectClass} · {item.missionName}
                    </p>
                    <h3 className="font-display text-base font-semibold text-white mt-0.5">
                      {item.subLabel}
                    </h3>
                  </div>
                  <span className="font-mono text-sm font-bold text-yellow-400 tabular-nums shrink-0">
                    {(item.confidence * 100).toFixed(0)}%
                  </span>
                </div>

                <DamageCategoryText category={item.damageState} />

                <p className="text-xs text-slate-300 leading-relaxed">{item.evidenceNote}</p>
              </div>

              <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-[11px] font-mono">
                <span className="text-slate-400 tabular-nums">
                  {item.lat.toFixed(4)}, {item.lng.toFixed(4)}
                </span>
                <CoordinateSourceText source={item.coordinateSource} />
              </div>
            </article>
          ))
        )}
      </section>
    </div>
  );
}
