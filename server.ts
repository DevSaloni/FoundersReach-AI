import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { connectDatabase, getDatabaseStatus } from './server/config/db.ts';
import { env } from './server/config/env.ts';
import { isAllowedRequestOrigin } from './server/middleware/auth.ts';
import { errorHandler } from './server/middleware/errorHandler.ts';
import authRoutes from './server/routes/authRoutes.ts';
import dashboardRoutes from './server/routes/dashboardRoutes.ts';
import founderRoutes from './server/routes/founderRoutes.ts';
import methodologyRoutes from './server/routes/methodologyRoutes.ts';
import outreachRoutes from './server/routes/outreachRoutes.ts';
import profileRoutes from './server/routes/profileRoutes.ts';
import startupRoutes from './server/routes/startupRoutes.ts';
import { getSmtpStatusSnapshot, verifySmtpTransport } from './server/services/emailSender.ts';
import { initializeStore } from './server/services/store.ts';

async function startServer() {
  const dbStatus = await connectDatabase();
  await initializeStore();
  console.log(`[FoundersReach AI] Database mode: ${dbStatus.mode} — ${dbStatus.reason}`);

  const smtpStatus = await verifySmtpTransport();
  console.log(`[FoundersReach AI] SMTP status: ${smtpStatus.statusMessage}`);

  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '4mb' }));
  app.use(express.urlencoded({ extended: true }));

  // CORS for separate frontend origins (e.g. Vercel frontend -> Render backend)
  app.use('/api', (req, res, next) => {
    const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin : '';
    if (originHeader && isAllowedRequestOrigin(req, originHeader)) {
      res.setHeader('Access-Control-Allow-Origin', originHeader);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Requested-With, Accept',
      );
      res.setHeader('Access-Control-Max-Age', '86400');
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    next();
  });

  // API Routes
  app.get('/api/health', (_req, res) => {
    const db = getDatabaseStatus();
    const smtp = getSmtpStatusSnapshot();
    res.json({
      ok: true,
      mode: db.mode,
      databaseName: db.databaseName,
      smtpConfigured: smtp.configured,
      smtpVerified: smtp.verified,
      smtpProvider: smtp.provider,
      smtpStatusMessage: smtp.statusMessage,
    });
  });
  app.use('/api/auth', authRoutes);
  app.use('/api/methodology', methodologyRoutes);
  app.use('/api/startups', startupRoutes);
  app.use('/api/founders', founderRoutes);
  app.use('/api/outreach', outreachRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api', profileRoutes);

  app.use(errorHandler);

  // Vite dev middleware in development, static dist/ in production
  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd = env.nodeEnv === 'production' && fs.existsSync(distDir);

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(env.port, '0.0.0.0', () => {
    console.log(`[FoundersReach AI] Server listening on http://localhost:${env.port}`);
  });
}

startServer().catch((err) => {
  console.error('[FoundersReach AI] Fatal startup error:', err);
  process.exit(1);
});
