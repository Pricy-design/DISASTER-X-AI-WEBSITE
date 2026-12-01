import { memo } from 'react';
import { MissionAssessment } from '../types/disaster';

interface MissionSelectorBarProps {
  label?: string;
  missions: MissionAssessment[];
  activeMissionId: string;
  onSelect: (missionId: string) => void;
}

export const MissionSelectorBar = memo(function MissionSelectorBar({
  label = 'Active Mission:',
  missions,
  activeMissionId,
  onSelect,
}: MissionSelectorBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={label}>
      <span className="text-xs text-slate-400 mr-1">{label}</span>
      {missions.map((m) => {
        const isSelected = m.id === activeMissionId;
        return (
          <button
            key={m.id}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelect(m.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400 focus-visible:outline-offset-2 ${
              isSelected
                ? 'bg-yellow-400 text-slate-950 border-yellow-400 font-semibold'
                : 'bg-[#0B1324] text-slate-300 border-slate-800 hover:border-slate-600'
            }`}
          >
            {m.name}
          </button>
        );
      })}
    </div>
  );
});
