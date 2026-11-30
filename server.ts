import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import cookieParser from 'cookie-parser';
import express from 'express';
import { injectSeoHtml } from './src/lib/seoData.ts';

const ENTRY_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.basename(ENTRY_DIR) === 'dist' ? path.resolve(ENTRY_DIR, '..') : ENTRY_DIR;
const hasDistBuild = fs.existsSync(path.join(ROOT, 'dist', 'index.html'));
const isCompiledEntry = path.basename(ENTRY_DIR) === 'dist' && hasDistBuild;

if (isCompiledEntry && !process.env.NODE_ENV) {
  process.env.NODE_ENV = 'production';
}

// Ensure persistent SQLite storage defaults before backend modules initialize
const dataDir = String(process.env.DATA_DIR || process.env.OASIS_DATA_DIR || '').trim();
process.env.DB_DIALECT ||= 'sqlite';
process.env.DB_STORAGE ||= dataDir ? path.resolve(dataDir, 'oasis.sqlite') : path.resolve(ROOT, 'oasis.sqlite');

if (process.env.DB_DIALECT === 'sqlite' && process.env.DB_STORAGE !== ':memory:') {
  fs.mkdirSync(path.dirname(path.resolve(process.env.DB_STORAGE)), { recursive: true });
}

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const importBackend = <T = any>(relPath: string): Promise<T> =>
  import(/* @vite-ignore */ pathToFileURL(path.resolve(ROOT, relPath)).href);

async function startServer() {
  const { initBackendSentry, captureBackendException } = await importBackend('backend/src/services/sentry.js');
  const { createHttpLogger, logger } = await importBackend('backend/src/services/logger.js');
  const { startBackupScheduler, stopBackupScheduler } = await importBackend('backend/src/services/backup.js');
  const { sendUptimeAlert, startUptimeWatchdog, stopUptimeWatchdog } = await importBackend('backend/src/services/monitoring.js');

  initBackendSentry();

  process.on('unhandledRejection', (reason) => {
    logger.error({ err: reason }, 'Unhandled Promise Rejection');
    captureBackendException(reason instanceof Error ? reason : new Error(String(reason)));
    sendUptimeAlert({
      key: 'unhandled_rejection',
      severity: 'critical',
      title: 'Unhandled Promise Rejection',
      message: reason instanceof Error ? reason.message : String(reason),
    }).catch(() => {});
  });

  process.on('uncaughtException', (err) => {
    logger.fatal({ err }, 'Uncaught Exception');
    captureBackendException(err);
  });

  const { bootstrapBackend } = await importBackend('backend/src/bootstrap.js');
  const { errorHandler, notFoundHandler } = await importBackend('backend/src/middleware/error.js');
  const { createCorsMiddleware, createHelmetMiddleware, verifyCookieCsrf } = await importBackend('backend/src/middleware/security.js');
  const { UPLOAD_DIR } = await importBackend('backend/src/middleware/upload.js');
  const { disconnectDb, sequelize } = await importBackend('backend/src/config/db.js');
  const { default: adminRoutes } = await importBackend('backend/src/routes/admin/index.js');
  const { default: authRoutes } = await importBackend('backend/src/routes/auth.js');
  const { default: blogRoutes } = await importBackend('backend/src/routes/blog.js');
  const { default: guestRestaurantRoutes } = await importBackend('backend/src/routes/guestRestaurant.js');
  const { default: paymentClaimsRoutes } = await importBackend('backend/src/routes/paymentClaims.js');
  const { default: publicRoutes } = await importBackend('backend/src/routes/public.js');

  await bootstrapBackend();
  logger.info('Oasis Resort database initialized and seeded');

  startUptimeWatchdog();
  startBackupScheduler();

  // Background iCal sync every 15 minutes when enabled inbound feeds exist
  const { syncAllIcalSources } = await importBackend('backend/src/services/ical.js');
  const icalTimer = setInterval(() => {
    syncAllIcalSources({ onlyAuto: true }).catch((err: unknown) => {
      logger.error({ err }, 'Background iCal auto-sync failed');
    });
  }, 15 * 60 * 1000).unref();

  const app = express();
  app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);
  app.disable('x-powered-by');
  app.use(createHelmetMiddleware());
  app.use(createCorsMiddleware());
  app.use(createHttpLogger());
  app.use(cookieParser());
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: string }).rawBody = buf.toString('utf8');
      },
    }),
  );
  app.use(verifyCookieCsrf);

  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  app.use('/uploads', express.static(UPLOAD_DIR, {
    maxAge: '30d',
    setHeaders: (res) => res.set('Cross-Origin-Resource-Policy', 'cross-origin'),
  }));

  app.get('/api/health/live', (_req, res) => {
    res.status(200).json({ ok: true, uptimeSeconds: Math.round(process.uptime()) });
  });

  app.get('/api/health', async (_req, res) => {
    const start = Date.now();
    const db = await sequelize.authenticate().then(() => 'connected', () => 'disconnected');
    res.status(db === 'connected' ? 200 : 503).json({
      ok: db === 'connected',
      db,
      latencyMs: Date.now() - start,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/public/restaurant', guestRestaurantRoutes);
  app.use('/api/public/blog', blogRoutes);
  app.use('/api/public/payments', paymentClaimsRoutes);
  app.use('/api/public', publicRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api', notFoundHandler);
  app.use('/uploads', notFoundHandler);

  const getBaseUrl = (req: express.Request) => {
    if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, '');
    const safeHost = String(req.get('host') || 'localhost:3000').replace(/[^a-zA-Z0-9.:-]/g, '');
    const safeProto = req.protocol === 'https' ? 'https' : 'http';
    return `${safeProto}://${safeHost}`;
  };

  // Google Search Console verification file & crawl helpers
  app.get('/google4b4884c913b24aa5.html', (_req, res) => {
    res.type('text/html').send('google-site-verification: google4b4884c913b24aa5.html');
  });

  app.get('/robots.txt', (req, res) => {
    const baseUrl = getBaseUrl(req);
    res.type('text/plain').send(
      `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api\n\nSitemap: ${baseUrl}/sitemap.xml\n`,
    );
  });

  app.get('/sitemap.xml', (req, res) => {
    const baseUrl = getBaseUrl(req);
    const pages = [
      '/',
      '/rooms',
      '/book',
      '/facilities',
      '/activities',
      '/experiences',
      '/dining',
      '/offers',
      '/around',
      '/gallery',
      '/blog',
      '/about',
      '/reviews',
      '/events',
      '/virtual-tour',
      '/directions',
      '/visit',
      '/faq',
      '/contact',
    ];
    const urls = pages
      .map(
        (p) =>
          `  <url>\n    <loc>${baseUrl}${p}</loc>\n    <changefreq>${p === '/' ? 'daily' : 'weekly'}</changefreq>\n    <priority>${p === '/' ? '1.0' : '0.8'}</priority>\n  </url>`,
      )
      .join('\n');
    res
      .type('application/xml')
      .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
  });

  const isProd = process.env.NODE_ENV === 'production' || isCompiledEntry;
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);
    app.use(async (req, res, next) => {
      if ((req.method !== 'GET' && req.method !== 'HEAD') || path.extname(req.path)) return next();
      try {
        const rawTemplate = fs.readFileSync(path.resolve(ROOT, 'index.html'), 'utf-8');
        const seoTemplate = injectSeoHtml(rawTemplate, req.path, getBaseUrl(req));
        const html = await vite.transformIndexHtml(req.originalUrl, seoTemplate);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(ROOT, 'dist');
    const distIndex = path.join(distDir, 'index.html');
    if (!fs.existsSync(distIndex)) {
      throw new Error('Production frontend build not found at dist/index.html. Run "npm run build" first.');
    }
    const distTemplate = fs.readFileSync(distIndex, 'utf-8');
    app.use('/server.mjs', notFoundHandler);
    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '1h',
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (base === 'sw.js' || base === 'manifest.webmanifest' || base.startsWith('workbox-')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      }),
    );
    app.use((req, res, next) => {
      if ((req.method !== 'GET' && req.method !== 'HEAD') || path.extname(req.path)) return next();
      const html = injectSeoHtml(distTemplate, req.path, getBaseUrl(req));
      res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
    });
  }

  app.use(errorHandler);

  const server = app.listen(PORT, HOST, () => {
    console.log(`Oasis Resort Skardu server running on http://${HOST}:${PORT}`);
  });

  server.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code === 'EADDRINUSE') {
      logger.error({ port: PORT }, `Port ${PORT} is already in use`);
    } else {
      logger.error({ err: error }, 'HTTP server error');
    }
    process.exit(1);
  });

  const shutdown = (signal: string) => {
    logger.info({ signal }, 'Shutting down Oasis Resort server');
    clearInterval(icalTimer);
    stopBackupScheduler();
    stopUptimeWatchdog();
    server.close(async () => {
      await disconnectDb().catch(() => {});
      process.exit(0);
    });
    server.closeAllConnections?.();
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((err) => {
  console.error('Failed to start Oasis Resort server:', err);
  process.exit(1);
});
