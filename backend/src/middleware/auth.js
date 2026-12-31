'use strict';

const jwt = require('jsonwebtoken');

const JWT_OPTIONS = { issuer: 'securetask-api', audience: 'securetask-web' };

function signToken(user, config) {
  return jwt.sign({ role: user.role }, config.jwtSecret, {
    ...JWT_OPTIONS,
    subject: String(user.id),
    expiresIn: config.jwtExpiresIn,
  });
}

function cookieOptions(config) {
  return {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'strict',
    path: '/',
  };
}

function setSessionCookie(res, token, config) {
  res.cookie(config.cookieName, token, {
    ...cookieOptions(config),
    maxAge: 60 * 60 * 1000,
  });
}

function clearSessionCookie(res, config) {
  res.clearCookie(config.cookieName, cookieOptions(config));
}

function extractToken(req, config) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return req.cookies ? req.cookies[config.cookieName] : undefined;
}

function resolveUserFromToken(db, config, token) {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, config.jwtSecret, JWT_OPTIONS);
    const user = db
      .prepare(
        'SELECT id, name, email, role, is_active, created_at, last_login_at FROM users WHERE id = ?'
      )
      .get(Number(payload.sub));
    if (!user || !user.is_active) return null;
    return user;
  } catch {
    return null;
  }
}

function authenticate(req, res, next) {
  const { db, config } = req.app.locals;
  const token = extractToken(req, config);
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized', message: 'Authentification requise.' });
  }
  const user = resolveUserFromToken(db, config, token);
  if (!user) {
    return res
      .status(401)
      .json({ error: 'Unauthorized', message: 'Session invalide ou expirée.' });
  }
  req.user = user;
  return next();
}

function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Unauthorized', message: 'Authentification requise.' });
  }
  if (req.user.role !== 'admin') {
    return res
      .status(403)
      .json({ error: 'Forbidden', message: 'Privilèges administrateur requis.' });
  }
  return next();
}

module.exports = {
  signToken,
  setSessionCookie,
  clearSessionCookie,
  extractToken,
  resolveUserFromToken,
  authenticate,
  requireAdmin,
};
