import { describe, expect, it } from 'vitest';
import { SAMPLE_MISSIONS } from '../data/sampleMissions';
import {
  analyzeUploadedMediaSimulation,
  buildCollaborativeAgentPlan,
  createAffectedZoneForMission,
} from '../services/inferenceAdapter';

describe('inferenceAdapter', () => {
  it('produces deterministic simulated detections with sanitized labels and honest unavailable sensor fields', async () => {
    const mission = await analyzeUploadedMediaSimulation({
      file: { name: 'flood_pass_<test>.jpg', size: 204800 },
      mediaUrl: 'blob:mock-url',
      mediaType: 'image',
      sectorName: 'Sector <East>',
      disasterType: 'Coastal Flood',
      acquisitionSource: 'UAV Optical',
      baseLat: 29.74,
      baseLng: -95.33,
    });

    expect(mission.isSimulatedAnalysis).toBe(true);
    expect(mission.isSample).toBe(false);
    expect(mission.sector).toBe('Sector East');
    expect(mission.altitudeMeters).toBeNull();
    expect(mission.gnss.fixType).toBe('Unavailable');
    expect(mission.cameraOrientation.source).toBe('Unavailable');
    expect(mission.detections.length).toBeGreaterThanOrEqual(6);
    expect(mission.detections.some((d) => d.objectClass === 'person')).toBe(true);
    expect(mission.detections.some((d) => d.objectClass === 'vehicle')).toBe(true);
    expect(mission.detections.some((d) => d.objectClass === 'building')).toBe(true);

    const zone = createAffectedZoneForMission(mission);
    expect(zone.missionId).toBe(mission.id);
    expect(zone.polygon).toHaveLength(4);
    expect(zone.coordinateSource).toBe('Sample Telemetry');
  });

  it('builds a 5-agent collaborative plan with prioritized directives', () => {
    const plan = buildCollaborativeAgentPlan(SAMPLE_MISSIONS[1]);
    expect(plan.isSimulated).toBe(true);
    expect(plan.agents).toHaveLength(5);
    expect(plan.agents.map((a) => a.name)).toEqual([
      'Image Analysis Agent',
      'Damage Assessment Agent',
      'Geospatial Analysis Agent',
      'Resource Planning Agent',
      'Emergency Response Recommendation Agent',
    ]);
    expect(plan.priorities).toHaveLength(3);
    expect(plan.priorities[0].priority).toBe('P1 Immediate');
  });

  it('handles empty detections safely without division by zero', () => {
    const emptyMission = { ...SAMPLE_MISSIONS[0], detections: [] };
    const plan = buildCollaborativeAgentPlan(emptyMission);
    expect(plan.agents[0].confidence).toBe(0.85);
  });
});
