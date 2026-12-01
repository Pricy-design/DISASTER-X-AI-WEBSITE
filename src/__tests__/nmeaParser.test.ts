import { describe, expect, it } from 'vitest';
import { NAVIC_DEMO_PRESETS } from '../data/navicSamples';
import {
  computeNmeaChecksum,
  MAX_NMEA_PAYLOAD_BYTES,
  parseNmeaCoordinate,
  parseNmeaSentences,
  verifyNmeaChecksum,
} from '../utils/nmeaParser';

describe('nmeaParser', () => {
  it('computes and verifies NMEA 0183 XOR checksums accurately', () => {
    const body = 'GIGGA,084215.00,1127.9720,N,07608.0280,E,4,07,0.8,912.4,M,-88.2,M,1.2,0014';
    const cs = computeNmeaChecksum(body);
    expect(cs).toMatch(/^[0-9A-F]{2}$/);
    const full = `$${body}*${cs}`;
    expect(verifyNmeaChecksum(full)).toBe(true);
    expect(verifyNmeaChecksum(`$${body}*FF`)).toBe(false);
    expect(verifyNmeaChecksum('GIGGA,missing,dollar')).toBe(false);
  });

  it('parses DDMM.MMMM coordinates in N/S/E/W hemispheres and rejects out-of-range values', () => {
    expect(parseNmeaCoordinate('1127.9720', 'N', false)).toBeCloseTo(11.4662, 4);
    expect(parseNmeaCoordinate('07608.0280', 'E', true)).toBeCloseTo(76.1338, 4);
    expect(parseNmeaCoordinate('1127.9720', 'S', false)).toBeCloseTo(-11.4662, 4);
    expect(parseNmeaCoordinate('09519.1040', 'W', true)).toBeCloseTo(-95.3184, 4);
    expect(parseNmeaCoordinate('9500.0000', 'N', false)).toBeNull(); // > 90 deg
    expect(parseNmeaCoordinate('18500.0000', 'E', true)).toBeNull(); // > 180 deg
  });

  it('parses all three India NavIC demonstration presets cleanly', () => {
    for (const preset of NAVIC_DEMO_PRESETS) {
      const result = parseNmeaSentences(preset.nmeaLog, {
        dataOrigin: 'Demonstration Data',
        sourceLabel: preset.title,
      });

      expect(result.valid).toBe(true);
      expect(result.warnings).toHaveLength(0);
      expect(result.snapshot).toBeDefined();
      const snap = result.snapshot!;

      expect(snap.dataOrigin).toBe('Demonstration Data');
      expect(snap.connectionStatus).toBe('Demonstration Mode');
      expect(snap.constellations).toContain('NavIC (IRNSS)');
      expect(snap.latitude).not.toBeNull();
      expect(snap.longitude).not.toBeNull();
      expect(snap.altitudeMeters).toBeCloseTo(preset.altitudeMeters, 1);
      expect(snap.satellites.length).toBeGreaterThanOrEqual(6);
      expect(snap.horizontalAccuracyMeters).not.toBeNull();
      expect(snap.accuracySource).toBe('Receiver GST Error Estimate');
      expect(snap.timestampUtc).toContain('2026-11-30');
    }
  });

  it('distinguishes pure NavIC ($GI*) from Multi-Constellation ($GN* + $GP*)', () => {
    const wayanad = parseNmeaSentences(NAVIC_DEMO_PRESETS[0].nmeaLog, {
      dataOrigin: 'Uploaded NMEA Record',
      sourceLabel: 'Wayanad Flight Log',
    });
    expect(wayanad.snapshot?.systemName).toBe('NavIC');

    const kaziranga = parseNmeaSentences(NAVIC_DEMO_PRESETS[1].nmeaLog, {
      dataOrigin: 'Uploaded NMEA Record',
      sourceLabel: 'Kaziranga Multi-GNSS Log',
    });
    expect(kaziranga.snapshot?.systemName).toBe('NavIC + Multi-Constellation GNSS');
    expect(kaziranga.snapshot?.constellations).toContain('GPS');
    expect(kaziranga.snapshot?.constellations).toContain('NavIC (IRNSS)');
  });

  it('reports empty satellites and Not Reported accuracy honestly when GSV and GST are absent', () => {
    const ggaBody = 'GIGGA,084215.00,1127.9720,N,07608.0280,E,1,06,1.1,540.0,M,,';
    const minimal = `$${ggaBody}*${computeNmeaChecksum(ggaBody)}`;
    const result = parseNmeaSentences(minimal, {
      dataOrigin: 'Uploaded NMEA Record',
      sourceLabel: 'Minimal GGA Only',
    });

    expect(result.valid).toBe(true);
    expect(result.snapshot?.satellites).toEqual([]);
    expect(result.snapshot?.horizontalAccuracyMeters).toBeNull();
    expect(result.snapshot?.accuracySource).toBe('Unavailable');
  });

  it('rejects invalid checksums, empty input, and oversized NMEA logs', () => {
    expect(
      parseNmeaSentences('', { dataOrigin: 'Uploaded NMEA Record', sourceLabel: 'Empty' }).valid
    ).toBe(false);

    expect(
      parseNmeaSentences(
        '$GIGGA,084215.00,1127.9720,N,07608.0280,E,4,07,0.8,912.4,M,-88.2,M,1.2,0014*00',
        { dataOrigin: 'Uploaded NMEA Record', sourceLabel: 'Bad Checksum' }
      ).valid
    ).toBe(false);

    const huge = 'A'.repeat(MAX_NMEA_PAYLOAD_BYTES + 10);
    expect(
      parseNmeaSentences(huge, { dataOrigin: 'Uploaded NMEA Record', sourceLabel: 'Huge' }).valid
    ).toBe(false);
  });
});
