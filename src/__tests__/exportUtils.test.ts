import { describe, expect, it } from 'vitest';
import { AFFECTED_ZONES, SAMPLE_MISSIONS } from '../data/sampleMissions';
import { buildCollaborativeAgentPlan } from '../services/inferenceAdapter';
import {
  escapeCsvCell,
  generateDetectionsCsvString,
  generateGeoJsonObject,
  generateSummaryReportText,
} from '../utils/exportUtils';

describe('exportUtils', () => {
  const mission = SAMPLE_MISSIONS[0];

  it('escapes commas, quotes, and neutralizes spreadsheet formula prefixes', () => {
    expect(escapeCsvCell('hello, world')).toBe('"hello, world"');
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
    expect(escapeCsvCell('+SUM(A1:A2)')).toBe("'+SUM(A1:A2)");
  });

  it('generates CSV with required headers, coordinates, timestamps, and simulated mode', () => {
    const csv = generateDetectionsCsvString(mission, mission.detections);
    const lines = csv.split('\n');
    expect(lines[0]).toContain('object_class');
    expect(lines[0]).toContain('gnss_system');
    expect(lines[0]).toContain('gnss_data_origin');
    expect(lines[0]).toContain('altitude_m');
    expect(lines[0]).toContain('latitude');
    expect(lines[0]).toContain('longitude');
    expect(lines[0]).toContain('timestamp_utc');
    expect(lines[0]).toContain('confidence_score');
    expect(lines.length).toBe(mission.detections.length + 1);
    expect(lines[1]).toContain('Simulated Demonstration');
  });

  it('generates RFC 7946 GeoJSON with [lng, lat] Point features and Polygon zones', () => {
    const geojson = generateGeoJsonObject(mission, mission.detections, AFFECTED_ZONES);
    expect(geojson.type).toBe('FeatureCollection');
    expect(geojson.metadata.simulatedAnalysis).toBe(true);
    expect(geojson.metadata.gnssSystem).toBeDefined();
    expect(geojson.metadata.gnssDataOrigin).toBeDefined();

    const pointFeature = geojson.features.find((f) => f.geometry.type === 'Point');
    const polyFeature = geojson.features.find((f) => f.geometry.type === 'Polygon');
    expect(pointFeature).toBeDefined();
    expect(polyFeature).toBeDefined();

    if (pointFeature && pointFeature.geometry.type === 'Point') {
      // Longitude first in GeoJSON
      expect(pointFeature.geometry.coordinates[0]).toBeLessThan(0);
      expect(pointFeature.geometry.coordinates[1]).toBeGreaterThan(0);
    }
  });

  it('generates structured Markdown situation report containing directives and inventory', () => {
    const plan = buildCollaborativeAgentPlan(mission);
    const md = generateSummaryReportText(mission, plan);
    expect(md).toContain('# DISASTER-X AI — SITUATION ASSESSMENT REPORT');
    expect(md).toContain(mission.name);
    expect(md).toContain('Navigation System:');
    expect(md).toContain('SIMULATED DEMONSTRATION MODE');
    expect(md).toContain('P1 Immediate');
  });
});
