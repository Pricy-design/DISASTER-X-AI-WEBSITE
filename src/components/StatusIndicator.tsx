import { AlertOctagon, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { CoordinateSource, DamageCategory, SeverityLevel } from '../types/disaster';

export function SeverityText({ level }: { level: SeverityLevel }) {
  if (level === 'Critical') {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-rose-400 whitespace-nowrap">
        <AlertOctagon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Critical</span>
      </span>
    );
  }
  if (level === 'Severe') {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-yellow-400 whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Severe</span>
      </span>
    );
  }
  if (level === 'Moderate') {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-amber-300 whitespace-nowrap">
        <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Moderate</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-emerald-400 whitespace-nowrap">
      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Low</span>
    </span>
  );
}

export function DamageCategoryText({ category }: { category: DamageCategory }) {
  const toneClass =
    category === 'Collapsed Structure' || category === 'Thermal Burn Scar'
      ? 'text-rose-400'
      : category === 'Flooded Zone'
        ? 'text-sky-400'
        : category === 'Partially Damaged'
          ? 'text-yellow-400'
          : 'text-emerald-400';

  const symbol =
    category === 'Collapsed Structure' || category === 'Thermal Burn Scar'
      ? '▲'
      : category === 'Flooded Zone'
        ? '◆'
        : category === 'Partially Damaged'
          ? '■'
          : '●';

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${toneClass}`}>
      <span aria-hidden="true" className="text-[10px]">
        {symbol}
      </span>
      <span>{category}</span>
    </span>
  );
}

export function CoordinateSourceText({ source }: { source: CoordinateSource }) {
  const isVerified = source === 'Field Verified';
  return (
    <span
      className={`inline-flex items-center gap-1 font-mono text-[11px] whitespace-nowrap ${
        isVerified ? 'text-emerald-400' : 'text-slate-400'
      }`}
    >
      <span aria-hidden="true">{isVerified ? '✓' : '○'}</span>
      <span>{source}</span>
    </span>
  );
}
