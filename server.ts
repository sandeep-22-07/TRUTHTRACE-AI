import path from 'node:path';
import fs from 'node:fs';
import express, { type NextFunction, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import { createServer as createViteServer } from 'vite';
import { config, ensureStorageDirs } from './src/server/config.ts';
import { getDb } from './src/server/db/index.ts';
import { apiRouter } from './src/server/routes/api.ts';
import { corsAllowlist, securityHeaders } from './src/server/services/security.ts';

async function startServer() {
  ensureStorageDirs();
  getDb(); // Initialize SQLite schema & migrations on startup

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(securityHeaders);
  app.use(corsAllowlist);
  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: false, limit: '2mb' }));

  app.use('/api', apiRouter);

  // Unknown API route handler
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (!config.isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(503).send('Application build not found.');
      }
    });
  }

  // Safe error handler (never expose internal stack traces or DB internals)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[server error]', err);
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  app.listen(config.port, '0.0.0.0', () => {
    console.log(
      `TRUTHTRACE AI server listening on http://localhost:${config.port} (db: ${getDb().driver}, mode: ${config.nodeEnv})`,
    );
  });
}

startServer().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
