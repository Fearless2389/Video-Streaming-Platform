'use strict';

const path = require('path');
const fs = require('fs');
const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoSanitize = require('express-mongo-sanitize');
const pinoHttp = require('pino-http');
const swaggerUi = require('swagger-ui-express');

const env = require('./config/env');
const logger = require('./utils/logger');
const { connectDb } = require('./config/db');
const { notFoundHandler, errorHandler } = require('./middleware/error');
const { apiLimiter } = require('./middleware/rateLimit');
const openapiSpec = require('./docs/openapi');

const authRoutes = require('./routes/auth.routes');
const videoRoutes = require('./routes/videos.routes');
const userRoutes = require('./routes/users.routes');
const engagementRoutes = require('./routes/engagement.routes');
const analyticsRoutes = require('./routes/analytics.routes');
const { attachIo } = require('./sockets');
const { startTranscodeNotifier } = require('./sockets/notify-on-transcode');

async function buildApp() {
  fs.mkdirSync(env.storageDir, { recursive: true });

  const app = express();

  app.disable('x-powered-by');
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' }, // allow video segments to be fetched cross-origin
    }),
  );
  app.use(
    cors({
      origin: [env.webOrigin, env.embedOrigin],
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: false, limit: '2mb' }));
  app.use(mongoSanitize());
  app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url.startsWith('/storage/') } }));

  app.get('/health', (_req, res) => res.json({ ok: true, ts: new Date().toISOString() }));

  // Static streaming for HLS segments and thumbs. range support is built into express.static.
  app.use(
    '/storage',
    express.static(env.storageDir, {
      fallthrough: false,
      maxAge: '1y',
      etag: true,
      setHeaders(res, filePath) {
        if (filePath.endsWith('.m3u8')) {
          res.setHeader('Cache-Control', 'public, max-age=10');
        } else if (filePath.endsWith('.ts')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    }),
  );

  app.use('/api', apiLimiter);
  app.use('/api/auth', authRoutes);
  app.use('/api', engagementRoutes); // mounts /videos/:id/{like,comments,...} and /comments/:id
  app.use('/api', analyticsRoutes);  // mounts /analytics/events and /creator/analytics/*
  app.use('/api/videos', videoRoutes);
  app.use('/api/users', userRoutes);

  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapiSpec));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

async function start() {
  await connectDb();
  const app = await buildApp();
  const server = http.createServer(app);

  const io = attachIo(server);
  app.locals.io = io;
  startTranscodeNotifier();

  server.listen(env.port, () => {
    logger.info(`api listening on http://localhost:${env.port}`);
    logger.info(`swagger UI at http://localhost:${env.port}/api/docs`);
    logger.info(`socket.io listening (namespaces: /views, /notifications)`);
  });

  const shutdown = (signal) => {
    logger.info({ signal }, 'shutting down');
    io.close();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (require.main === module) {
  start().catch((err) => {
    logger.error({ err }, 'failed to start');
    process.exit(1);
  });
}

module.exports = { buildApp };
