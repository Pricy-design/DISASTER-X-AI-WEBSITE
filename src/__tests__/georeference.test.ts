import { describe, expect, it } from 'vitest';
import { projectBoundingBoxToGeo } from '../utils/georeference';

describe('georeference projectBoundingBoxToGeo', () => {
  it('projects centered bounding box cleanly to the UAV nadir coordinate', () => {
    const result = projectBoundingBoxToGeo({
      bbox: { x: 45, y: 45, w: 10, h: 10 },
      centerLat: 11.4662,
      centerLng: 76.1338,
      altitudeMeters: 120,
      cameraOrientation: {
        pitchDeg: -90,
        yawDeg: 0,
        rollDeg: 0,
        fovDeg: 84,
        source: 'Operator Entry',
      },
    });

    expect(result.method).toBe('Camera Footprint Projection');
    expect(result.lat).toBeCloseTo(11.4662, 5);
    expect(result.lng).toBeCloseTo(76.1338, 5);
  });

  it('derives FOV from focalLengthMm and sensorWidthMm and applies yaw rotation', () => {
    // Center in top-right quadrant -> positive east & north when yaw=0
    const yaw0 = projectBoundingBoxToGeo({
      bbox: { x: 75, y: 15, w: 10, h: 10 },
      centerLat: 19.8135,
      centerLng: 85.8312,
      altitudeMeters: 150,
      cameraOrientation: {
        pitchDeg: -90,
        yawDeg: 0,
        rollDeg: 0,
        fovDeg: null,
        focalLengthMm: 24,
        sensorWidthMm: 36,
        source: 'Operator Entry',
      },
    });

    expect(yaw0.method).toBe('Camera Footprint Projection');
    expect(yaw0.lat).toBeGreaterThan(19.8135);
    expect(yaw0.lng).toBeGreaterThan(85.8312);

    // Rotate yaw 90 deg -> displacement rotates orthogonally
    const yaw90 = projectBoundingBoxToGeo({
      bbox: { x: 75, y: 15, w: 10, h: 10 },
      centerLat: 19.8135,
      centerLng: 85.8312,
      altitudeMeters: 150,
      cameraOrientation: {
        pitchDeg: -90,
        yawDeg: 90,
        rollDeg: 0,
        fovDeg: null,
        focalLengthMm: 24,
        sensorWidthMm: 36,
        source: 'Operator Entry',
      },
    });

    expect(yaw90.method).toBe('Camera Footprint Projection');
    expect(yaw90.lat).toBeLessThan(19.8135);
    expect(yaw90.lng).toBeGreaterThan(85.8312);
  });

  it('falls back to planar sector offset when altitude or camera intrinsics are unavailable', () => {
    const result = projectBoundingBoxToGeo({
      bbox: { x: 10, y: 10, w: 10, h: 10 },
      centerLat: 26.6542,
      centerLng: 93.3612,
      altitudeMeters: null,
      cameraOrientation: {
        pitchDeg: null,
        yawDeg: null,
        rollDeg: null,
        fovDeg: null,
        source: 'Unavailable',
      },
    });

    expect(result.method).toBe('Fallback Sector Offset');
    expect(result.lat).toBeGreaterThan(26.6542);
    expect(result.lng).toBeLessThan(93.3612);
  });
});
