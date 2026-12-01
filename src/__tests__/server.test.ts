import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from 'http';
import { createServerApp } from '../../server';
import { NAVIC_DEMO_PRESETS } from '../data/navicSamples';

describe('Express server security and validation routes', () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    const app = createServerApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('returns simulated-demonstration health status without exposing secrets', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    expect(res.headers.get('x-content-options') || res.headers.get('x-content-type-options')).toBe(
      'nosniff'
    );
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.status).toBe('ok');
    expect(JSON.stringify(body)).not.toContain('ROBOFLOW_API_KEY');
  });

  it('rejects out-of-range coordinates on /api/v1/infer with 400', async () => {
    const res = await fetch(`${baseUrl}/api/v1/infer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: 'survey.jpg',
        mediaType: 'image',
        sector: 'Sector A',
        lat: 120,
        lng: -95.3,
      }),
    });
    expect(res.status).toBe(400);
  });

  it('accepts valid inference metadata and reports simulated fallback safely', async () => {
    const res = await fetch(`${baseUrl}/api/v1/infer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: 'survey.jpg',
        mediaType: 'image',
        sector: 'Sector A',
        lat: 29.74,
        lng: -95.33,
      }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { mode: string };
    expect(body.mode).toBe('simulated-demonstration');
  });

  it('reports disconnected NavIC receiver status initially without faking live fixes', async () => {
    const res = await fetch(`${baseUrl}/api/v1/navic/status`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      systemName: string;
      receiverConnected: boolean;
      latestFix: unknown;
    };
    expect(body.systemName).toBe('NavIC');
    expect(body.receiverConnected).toBe(false);
    expect(body.latestFix).toBeNull();
  });

  it('rejects invalid NMEA checksum payloads on /api/v1/navic/ingest with 400', async () => {
    const res = await fetch(`${baseUrl}/api/v1/navic/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nmea: '$GIGGA,084215.00,1127.9720,N,07608.0280,E,4,07,0.8,912.4,M,-88.2,M,1.2,0014*00',
        mode: 'live-receiver',
      }),
    });
    expect(res.status).toBe(400);
  });

  it('ingests valid NavIC NMEA live stream, updates status, and clears cleanly', async () => {
    const ingestRes = await fetch(`${baseUrl}/api/v1/navic/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nmea: NAVIC_DEMO_PRESETS[0].nmeaLog,
        mode: 'live-receiver',
        sourceLabel: 'UAV NavIC Receiver 01',
      }),
    });
    expect(ingestRes.status).toBe(200);
    const ingestBody = (await ingestRes.json()) as {
      accepted: boolean;
      dataOrigin: string;
      snapshot: { systemName: string; latitude: number };
    };
    expect(ingestBody.accepted).toBe(true);
    expect(ingestBody.dataOrigin).toBe('Live Receiver Telemetry');
    expect(ingestBody.snapshot.systemName).toBe('NavIC');
    expect(ingestBody.snapshot.latitude).toBeCloseTo(11.4662, 4);

    const statusRes = await fetch(`${baseUrl}/api/v1/navic/status`);
    const statusBody = (await statusRes.json()) as {
      receiverConnected: boolean;
      latestFix: { latitude: number } | null;
    };
    expect(statusBody.receiverConnected).toBe(true);
    expect(statusBody.latestFix?.latitude).toBeCloseTo(11.4662, 4);

    const clearRes = await fetch(`${baseUrl}/api/v1/navic/clear`, { method: 'POST' });
    expect(clearRes.status).toBe(200);

    const afterClear = (await (await fetch(`${baseUrl}/api/v1/navic/status`)).json()) as {
      receiverConnected: boolean;
      latestFix: unknown;
    };
    expect(afterClear.receiverConnected).toBe(false);
    expect(afterClear.latestFix).toBeNull();
  });

  it('enforces NAVIC_INGEST_TOKEN bearer auth when configured', async () => {
    const prevToken = process.env.NAVIC_INGEST_TOKEN;
    process.env.NAVIC_INGEST_TOKEN = 'test-navic-secret';
    try {
      const unauth = await fetch(`${baseUrl}/api/v1/navic/ingest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nmea: NAVIC_DEMO_PRESETS[0].nmeaLog, mode: 'live-receiver' }),
      });
      expect(unauth.status).toBe(401);

      const authed = await fetch(`${baseUrl}/api/v1/navic/ingest`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test-navic-secret',
        },
        body: JSON.stringify({ nmea: NAVIC_DEMO_PRESETS[0].nmeaLog, mode: 'uploaded-record' }),
      });
      expect(authed.status).toBe(200);
    } finally {
      if (prevToken === undefined) delete process.env.NAVIC_INGEST_TOKEN;
      else process.env.NAVIC_INGEST_TOKEN = prevToken;
    }
  });
});
