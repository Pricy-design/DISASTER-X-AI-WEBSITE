import { describe, expect, it } from 'vitest';
import { GROUND_CONTROL_POINTS, SAMPLE_MISSIONS } from '../data/sampleMissions';
import {
  computeDamageBreakdown,
  computeDashboardTotals,
  computeGeoreferencingAccuracy,
  computeTemporalDelta,
  haversineDistanceMeters,
} from '../utils/analytics';

describe('analytics utilities', () => {
  it('computes accurate dashboard totals across sample missions', () => {
    const totals = computeDashboardTotals(SAMPLE_MISSIONS);
    expect(totals.people).toBe(8);
    expect(totals.vehicles).toBe(12);
    expect(totals.buildings).toBe(9);
    expect(totals.area).toBe(13.31);
    expect(totals.maxSeverityScore).toBe(94);
    expect(totals.overallSeverity).toBe('Critical');
  });

  it('computes damage breakdown percentages summing cleanly across categories', () => {
    const breakdown = computeDamageBreakdown(SAMPLE_MISSIONS);
    const totalCount = breakdown.reduce((sum, b) => sum + b.count, 0);
    expect(totalCount).toBe(29);
    expect(breakdown.find((b) => b.label === 'Collapsed Structure')?.count).toBe(1);
    expect(breakdown.find((b) => b.label === 'Thermal Burn Scar')?.count).toBe(2);
  });

  it('calculates zero distance for identical coordinates and accurate Haversine offset', () => {
    expect(haversineDistanceMeters(29.7338, -95.3173, 29.7338, -95.3173)).toBe(0);
    const dist = haversineDistanceMeters(29.7338, -95.3173, 29.7347, -95.3173);
    expect(dist).toBeGreaterThan(95);
    expect(dist).toBeLessThan(105);
  });

  it('evaluates georeferencing RMSE, MAE, CE90, and tolerance pass rates against reference GCPs', () => {
    const report = computeGeoreferencingAccuracy(GROUND_CONTROL_POINTS, 10);
    expect(report.pointCount).toBe(GROUND_CONTROL_POINTS.length);
    expect(report.rmseMeters).not.toBeNull();
    expect(report.maeMeters).not.toBeNull();
    expect(report.ce90Meters).not.toBeNull();
    expect(report.rmseMeters!).toBeGreaterThan(0);
    expect(report.rmseMeters!).toBeLessThan(10);
    expect(report.ce90Meters!).toBeGreaterThanOrEqual(report.maeMeters! * 0.5);
    expect(report.residuals.every((r) => r.withinTolerance)).toBe(true);
  });

  it('returns Unmeasured null accuracy metrics for empty GCP list', () => {
    const empty = computeGeoreferencingAccuracy([]);
    expect(empty.pointCount).toBe(0);
    expect(empty.status).toBe('Unmeasured');
    expect(empty.rmseMeters).toBeNull();
    expect(empty.maeMeters).toBeNull();
  });

  it('flags ground control residuals exceeding the 10m threshold', () => {
    const outOfSpec = computeGeoreferencingAccuracy(
      [
        {
          id: 'gcp-far',
          missionId: 'msn-test',
          label: 'Offset Benchmark',
          observedLat: 29.7338,
          observedLng: -95.3173,
          referenceLat: 29.7347,
          referenceLng: -95.3173,
          referenceSource: 'Operator Reference Entry',
        },
      ],
      10
    );
    expect(outOfSpec.maeMeters).toBeGreaterThan(10);
    expect(outOfSpec.residuals[0].withinTolerance).toBe(false);
  });

  it('computes multi-temporal area and damaged-structure deltas', () => {
    const delta = computeTemporalDelta(SAMPLE_MISSIONS[0]);
    expect(delta.areaDeltaSqKm).toBe(3.87);
    expect(delta.damagedStructuresDelta).toBe(3);
    expect(delta.hoursElapsed).toBeGreaterThan(20);
  });
});
