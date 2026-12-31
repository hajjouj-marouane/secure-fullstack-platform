'use strict';

const path = require('node:path');

const DEV_SECRET = 'dev-only-secret-change-me-0123456789abcdef';
const TEST_SECRET = 'test-secret-0123456789abcdef0123456789abcdef';

function toInt(value, fallback) {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Charge la configuration depuis les variables d'environnement.
 * En production, JWT_SECRET est obligatoire et doit contenir >= 32 caractères.
 */
function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  const isProd = nodeEnv === 'production';
  const isTest = nodeEnv === 'test';

  let jwtSecret = env.JWT_SECRET;
  if (!jwtSecret) {
    if (isProd) {
      throw new Error('JWT_SECRET est obligatoire en production (32 caractères minimum).');
    }
    jwtSecret = isTest ? TEST_SECRET : DEV_SECRET;
  }
  if (jwtSecret.length < 32) {
    throw new Error('JWT_SECRET doit contenir au moins 32 caractères.');
  }

  return {
    env: nodeEnv,
    isProd,
    isTest,
    port: toInt(env.PORT, 4000),
    dbPath: env.DB_PATH || path.join(__dirname, '..', 'data', 'securetask.db'),
    jwtSecret,
    jwtExpiresIn: env.JWT_EXPIRES_IN || '1h',
    cookieName: env.COOKIE_NAME || 'securetask_session',
    cookieSecure: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : isProd,
    allowedOrigins: (env.ALLOWED_ORIGINS || 'http://localhost:5173,http://localhost:8080')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    bcryptRounds: toInt(env.BCRYPT_ROUNDS, isProd ? 12 : 10),
    rateLimit: {
      windowMs: toInt(env.RATE_LIMIT_WINDOW_MS, 60_000),
      globalMax: toInt(env.RATE_LIMIT_GLOBAL_MAX, 300),
      authWindowMs: toInt(env.AUTH_RATE_LIMIT_WINDOW_MS, 15 * 60_000),
      authMax: toInt(env.AUTH_RATE_LIMIT_MAX, 10),
    },
    adminEmail: (env.ADMIN_EMAIL || 'admin@securetask.local').toLowerCase(),
    adminPassword: env.ADMIN_PASSWORD || 'Admin@12345!',
    demoEmail: (env.DEMO_EMAIL || 'demo@securetask.local').toLowerCase(),
    demoPassword: env.DEMO_PASSWORD || 'Demo@12345!',
  };
}

module.exports = { loadConfig };
