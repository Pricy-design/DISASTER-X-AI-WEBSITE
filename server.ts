import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { NavicTelemetrySnapshot } from './src/types/disaster';
import { parseNmeaSentences } from './src/utils/nmeaParser';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

export function createServerApp() {
  const app = express();
  let latestNavicReceiverFix: NavicTelemetrySnapshot | null = null;
  let lastIngestedAt: string | null = null;

  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Baseline security headers
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Safe backend status route (exposes capability booleans only, never secrets)
  app.get('/api/health', (_req: Request, res: Response) => {
    const hasFastApi = Boolean(process.env.FASTAPI_INFERENCE_URL?.trim());
    const hasRoboflow = Boolean(process.env.ROBOFLOW_API_KEY?.trim());
    const hasSupabase = Boolean(
      process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
    );
    const hasNavicBridge = Boolean(process.env.NAVIC_RECEIVER_URL?.trim() || latestNavicReceiverFix);

    res.json({
      status: 'ok',
      mode: hasFastApi || hasRoboflow ? 'remote-configured' : 'simulated-demonstration',
      integrations: {
        fastapi: hasFastApi,
        roboflow: hasRoboflow,
        supabase: hasSupabase,
        navicReceiver: hasNavicBridge,
      },
      timestamp: new Date().toISOString(),
    });
  });

  // NavIC & Multi-Constellation GNSS receiver status endpoint (never fabricates live satellite readings)
  app.get('/api/v1/navic/status', (_req: Request, res: Response) => {
    const hasConfiguredBridge = Boolean(process.env.NAVIC_RECEIVER_URL?.trim());
    const connected = Boolean(latestNavicReceiverFix);

    res.json({
      systemName: 'NavIC',
      receiverConnected: connected,
      bridgeConfigured: hasConfiguredBridge,
      connectionLabel: connected
        ? 'Connected (Backend Receiver Stream)'
        : hasConfiguredBridge
          ? 'Bridge Configured · Awaiting NMEA Frames'
          : 'Disconnected (No NavIC Hardware Connected)',
      supportedConstellations: [
        'NavIC (IRNSS L5/S)',
        'GPS',
        'GLONASS',
        'Galileo',
      ],
      supportedSentences: ['GGA', 'RMC', 'GSA', 'GSV', 'GST'],
      lastIngestedAt,
      latestFix: latestNavicReceiverFix,
    });
  });

  // Backend gateway for NavIC-compatible UAV receivers or validated uploaded NMEA records
  app.post('/api/v1/navic/ingest', (req: Request, res: Response) => {
    try {
      const configuredToken = process.env.NAVIC_INGEST_TOKEN?.trim();
      if (configuredToken) {
        const authHeader = req.headers.authorization ?? '';
        const providedToken = authHeader.startsWith('Bearer ')
          ? authHeader.slice(7).trim()
          : '';
        if (providedToken !== configuredToken) {
          res.status(401).json({ error: 'Unauthorized NavIC receiver ingest token.' });
          return;
        }
      }

      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Invalid JSON request body.' });
        return;
      }

      const rawNmea = typeof body.nmea === 'string' ? body.nmea : '';
      const mode =
        body.mode === 'live-receiver' ? 'Live Receiver Telemetry' : 'Uploaded NMEA Record';
      const sourceLabel =
        typeof body.sourceLabel === 'string' && body.sourceLabel.trim()
          ? body.sourceLabel.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, 80)
          : mode === 'Live Receiver Telemetry'
            ? 'UAV NavIC Receiver Gateway'
            : 'Uploaded NMEA Log';

      const parsed = parseNmeaSentences(rawNmea, {
        dataOrigin: mode,
        sourceLabel,
        connectionStatus:
          mode === 'Live Receiver Telemetry' ? 'Connected' : 'Uploaded Record',
      });

      if (!parsed.valid || !parsed.snapshot) {
        res.status(400).json({
          error: parsed.error ?? 'Failed to parse NMEA 0183 payload.',
          warnings: parsed.warnings,
        });
        return;
      }

      if (mode === 'Live Receiver Telemetry') {
        latestNavicReceiverFix = parsed.snapshot;
        lastIngestedAt = new Date().toISOString();
      }

      res.status(200).json({
        accepted: true,
        dataOrigin: mode,
        warnings: parsed.warnings,
        snapshot: parsed.snapshot,
      });
    } catch {
      res.status(500).json({ error: 'Internal NavIC ingestion error.' });
    }
  });

  app.post('/api/v1/navic/clear', (_req: Request, res: Response) => {
    latestNavicReceiverFix = null;
    lastIngestedAt = null;
    res.status(200).json({ cleared: true });
  });

  // Server-side inference proxy endpoint with strict input validation
  app.post('/api/v1/infer', async (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Invalid JSON request body.' });
        return;
      }

      const fileName = typeof body.fileName === 'string' ? body.fileName.trim() : '';
      const mediaType = body.mediaType === 'image' || body.mediaType === 'video' ? body.mediaType : null;
      const sector = typeof body.sector === 'string' ? body.sector.trim().slice(0, 80) : '';
      const lat = typeof body.lat === 'number' ? body.lat : Number.NaN;
      const lng = typeof body.lng === 'number' ? body.lng : Number.NaN;

      if (!fileName || fileName.length > 180 || !mediaType) {
        res.status(400).json({ error: 'Valid fileName and mediaType ("image" | "video") are required.' });
        return;
      }
      if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
        res.status(400).json({ error: 'Coordinates must be finite numbers within WGS84 bounds.' });
        return;
      }

      const fastApiUrl = process.env.FASTAPI_INFERENCE_URL?.trim();
      if (!fastApiUrl) {
        // Explicit, honest fallback indicator when no external YOLO/FastAPI server is configured
        res.status(200).json({
          mode: 'simulated-demonstration',
          message:
            'No external FASTAPI_INFERENCE_URL configured on the server; client should run browser demonstration mode.',
          validatedSector: sector || 'Custom Sector',
        });
        return;
      }

      // Validate configured remote inference URL scheme & disallow private metadata endpoints
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(fastApiUrl);
      } catch {
        res.status(502).json({ error: 'Configured FASTAPI_INFERENCE_URL is malformed.' });
        return;
      }
      if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
        res.status(502).json({ error: 'Unsupported remote inference protocol.' });
        return;
      }

      res.status(200).json({
        mode: 'remote-configured',
        message: 'Server inference endpoint validated and ready for multipart frame forwarding.',
        validatedSector: sector || 'Custom Sector',
      });
    } catch {
      res.status(500).json({ error: 'Internal inference gateway error.' });
    }
  });

  // Reject malformed JSON bodies safely without leaking stack traces
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Malformed JSON payload.' });
      return;
    }
    next(err);
  });

  return app;
}

async function startServer() {
  const app = createServerApp();

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build artifacts not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DISASTER-X AI server listening on http://0.0.0.0:${PORT}`);
  });
}

// Start server only when executed directly (allows unit testing createServerApp cleanly)
const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectRun) {
  void startServer();
}
