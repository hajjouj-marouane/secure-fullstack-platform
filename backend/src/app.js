'use strict';

const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const { rateLimit } = require('express-rate-limit');

const { verifyOrigin } = require('./middleware/origin');
const { errorHandler } = require('./middleware/error');
const { createAuthRouter } = require('./routes/auth');
const { createTasksRouter } = require('./routes/tasks');
const { createUsersRouter } = require('./routes/users');
const { createAuditRouter } = require('./routes/audit');

function createRateLimiter({ windowMs, limit, message }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'TooManyRequests', message },
  });
}

/**
 * Construit l'application Express avec injection de dépendances (db, config),
 * ce qui facilite les tests d'intégration sur base en mémoire.
 */
function createApp({ db, config }) {
  const app = express();

  if (db === undefined || config === undefined) {
    throw new Error('createApp requiert { db, config }');
  }

  app.locals.db = db;
  app.locals.config = config;

  app.disable('x-powered-by');
  if (config.isProd) {
    app.set('trust proxy', 1);
  }

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginResourcePolicy: { policy: 'same-site' },
    })
  );
  app.use(express.json({ limit: '16kb' }));
  app.use(cookieParser());
  app.use(verifyOrigin(config));

  const globalLimiter = createRateLimiter({
    windowMs: config.rateLimit.windowMs,
    limit: config.rateLimit.globalMax,
    message: 'Trop de requêtes. Veuillez réessayer plus tard.',
  });
  const authLimiter = createRateLimiter({
    windowMs: config.rateLimit.authWindowMs,
    limit: config.rateLimit.authMax,
    message: 'Trop de tentatives d\u2019authentification. Veuillez réessayer plus tard.',
  });

  app.use(globalLimiter);

  app.get('/api/health', (req, res) => {
    res.json({
      status: 'ok',
      service: 'securetask-api',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authLimiter, createAuthRouter());
  app.use('/api/tasks', createTasksRouter());
  app.use('/api/users', createUsersRouter());
  app.use('/api/audit-logs', createAuditRouter());

  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'NotFound', message: 'Ressource API introuvable.' });
  });

  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
