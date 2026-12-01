import {
  DamageCategory,
  GroundControlPoint,
  MissionAssessment,
  SeverityLevel,
} from '../types/disaster';

export const GEOREF_TARGET_METERS = 10;

export interface DashboardTotals {
  people: number;
  vehicles: number;
  buildings: number;
  area: number;
  maxSeverityScore: number;
  overallSeverity: SeverityLevel;
}

export function computeDashboardTotals(missions: MissionAssessment[]): DashboardTotals {
  let people = 0;
  let vehicles = 0;
  let buildings = 0;
  let area = 0;
  let maxSeverityScore = 0;

  for (const m of missions) {
    area += m.affectedAreaSqKm;
    if (m.severityIndex > maxSeverityScore) maxSeverityScore = m.severityIndex;
    for (const d of m.detections) {
      if (d.objectClass === 'person') people++;
      else if (d.objectClass === 'vehicle') vehicles++;
      else if (d.objectClass === 'building') buildings++;
    }
  }

  const overallSeverity: SeverityLevel =
    maxSeverityScore >= 85
      ? 'Critical'
      : maxSeverityScore >= 70
        ? 'Severe'
        : maxSeverityScore >= 45
          ? 'Moderate'
          : 'Low';

  return {
    people,
    vehicles,
    buildings,
    area: Number(area.toFixed(2)),
    maxSeverityScore,
    overallSeverity,
  };
}

export interface DamageBreakdownItem {
  label: DamageCategory;
  count: number;
  pct: number;
}

export function computeDamageBreakdown(missions: MissionAssessment[]): DamageBreakdownItem[] {
  const categories: DamageCategory[] = [
    'Collapsed Structure',
    'Flooded Zone',
    'Thermal Burn Scar',
    'Partially Damaged',
    'Intact / Operational',
  ];

  const counts: Record<DamageCategory, number> = {
    'Collapsed Structure': 0,
    'Flooded Zone': 0,
    'Thermal Burn Scar': 0,
    'Partially Damaged': 0,
    'Intact / Operational': 0,
  };

  let total = 0;
  for (const m of missions) {
    for (const d of m.detections) {
      counts[d.damageState] = (counts[d.damageState] || 0) + 1;
      total++;
    }
  }

  return categories.map((label) => ({
    label,
    count: counts[label],
    pct: total > 0 ? Math.round((counts[label] / total) * 100) : 0,
  }));
}

/**
 * Computes great-circle geodesic distance in meters using the Haversine formula.
 */
export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

export interface GcpResidual extends GroundControlPoint {
  errorMeters: number;
  withinTolerance: boolean;
}

export type GeoreferencingTargetStatus =
  | 'Unmeasured'
  | 'Within Target'
  | 'Exceeds Target';

export interface GeoreferencingAccuracyReport {
  pointCount: number;
  targetMeters: number;
  status: GeoreferencingTargetStatus;
  rmseMeters: number | null;
  maeMeters: number | null;
  maxErrorMeters: number | null;
  ce90Meters: number | null;
  residuals: GcpResidual[];
}

export function computeGeoreferencingAccuracy(
  points: GroundControlPoint[],
  toleranceMeters = GEOREF_TARGET_METERS
): GeoreferencingAccuracyReport {
  if (points.length === 0) {
    return {
      pointCount: 0,
      targetMeters: toleranceMeters,
      status: 'Unmeasured',
      rmseMeters: null,
      maeMeters: null,
      maxErrorMeters: null,
      ce90Meters: null,
      residuals: [],
    };
  }

  const residuals: GcpResidual[] = points.map((pt) => {
    const errorMeters = haversineDistanceMeters(
      pt.observedLat,
      pt.observedLng,
      pt.referenceLat,
      pt.referenceLng
    );
    return {
      ...pt,
      errorMeters,
      withinTolerance: errorMeters <= toleranceMeters,
    };
  });

  const errors = residuals.map((r) => r.errorMeters).sort((a, b) => a - b);
  const sqSum = errors.reduce((sum, e) => sum + e * e, 0);
  const absSum = errors.reduce((sum, e) => sum + e, 0);
  const ce90Idx = Math.min(errors.length - 1, Math.floor(0.9 * (errors.length - 1)));
  const maeMeters = Number((absSum / residuals.length).toFixed(2));

  return {
    pointCount: residuals.length,
    targetMeters: toleranceMeters,
    status: maeMeters <= toleranceMeters ? 'Within Target' : 'Exceeds Target',
    rmseMeters: Number(Math.sqrt(sqSum / residuals.length).toFixed(2)),
    maeMeters,
    maxErrorMeters: errors[errors.length - 1],
    ce90Meters: errors[ce90Idx],
    residuals,
  };
}

export interface TemporalDeltaMetrics {
  areaDeltaSqKm: number;
  damagedStructuresDelta: number;
  currentDamagedStructures: number;
  hoursElapsed: number;
}

export function computeTemporalDelta(mission: MissionAssessment): TemporalDeltaMetrics {
  const damagedNow = mission.detections.filter(
    (d) => d.objectClass === 'building' && d.damageState !== 'Intact / Operational'
  ).length;

  const t0 = Date.parse(mission.temporalBaseline.baselineCapturedAt);
  const t1 = Date.parse(mission.capturedAt);
  const hoursElapsed =
    Number.isFinite(t0) && Number.isFinite(t1) && t1 > t0
      ? Number(((t1 - t0) / 3600000).toFixed(1))
      : 0;

  return {
    areaDeltaSqKm: Number(
      (mission.affectedAreaSqKm - mission.temporalBaseline.baselineAffectedAreaSqKm).toFixed(2)
    ),
    damagedStructuresDelta:
      damagedNow - mission.temporalBaseline.baselineDamagedStructures,
    currentDamagedStructures: damagedNow,
    hoursElapsed,
  };
}
