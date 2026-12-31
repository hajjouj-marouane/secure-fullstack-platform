'use strict';

const express = require('express');
const { registerSchema, loginSchema } = require('../validation');
const { validateBody } = require('../middleware/validate');
const { authenticate, signToken, setSessionCookie, clearSessionCookie, extractToken, resolveUserFromToken } = require('../middleware/auth');
const { asyncHandler, clientIp, nowIso } = require('../utils/http');
const { hashPassword, verifyPassword } = require('../utils/password');
const { publicUser } = require('../utils/serializers');
const { logAudit } = require('../services/audit');

function createAuthRouter() {
  const router = express.Router();

  router.post(
    '/register',
    validateBody(registerSchema),
    asyncHandler(async (req, res) => {
      const { db, config } = req.app.locals;
      const { name, email, password } = req.body;

      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (existing) {
        return res.status(409).json({
          error: 'EmailAlreadyExists',
          message: 'Un compte existe déjà avec cette adresse e-mail.',
        });
      }

      const passwordHash = await hashPassword(password, config.bcryptRounds);
      const result = db
        .prepare(
          `INSERT INTO users (name, email, password_hash, role, is_active, created_at)
           VALUES (?, ?, ?, 'user', 1, ?)`
        )
        .run(name, email, passwordHash, nowIso());

      const user = db
        .prepare('SELECT * FROM users WHERE id = ?')
        .get(Number(result.lastInsertRowid));

      logAudit(db, {
        userId: user.id,
        actorEmail: user.email,
        action: 'auth.register',
        resource: 'user',
        resourceId: user.id,
        details: { role: 'user' },
        ip: clientIp(req),
      });

      setSessionCookie(res, signToken(user, config), config);
      return res.status(201).json({ user: publicUser(user) });
    })
  );

  router.post(
    '/login',
    validateBody(loginSchema),
    asyncHandler(async (req, res) => {
      const { db, config } = req.app.locals;
      const { email, password } = req.body;

      const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
      const passwordOk = user ? await verifyPassword(password, user.password_hash) : false;

      if (!user || !user.is_active || !passwordOk) {
        logAudit(db, {
          userId: user ? user.id : null,
          actorEmail: email,
          action: 'auth.login_failed',
          resource: 'auth',
          details: {
            reason: !user
              ? 'unknown_account'
              : !user.is_active
                ? 'inactive_account'
                : 'invalid_credentials',
          },
          ip: clientIp(req),
        });
        return res.status(401).json({
          error: 'InvalidCredentials',
          message: 'E-mail ou mot de passe incorrect.',
        });
      }

      const loginTime = nowIso();
      db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(loginTime, user.id);
      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);

      logAudit(db, {
        userId: user.id,
        actorEmail: user.email,
        action: 'auth.login',
        resource: 'auth',
        resourceId: user.id,
        ip: clientIp(req),
      });

      setSessionCookie(res, signToken(updated, config), config);
      return res.json({ user: publicUser(updated) });
    })
  );

  router.post('/logout', (req, res) => {
    const { db, config } = req.app.locals;
    const token = extractToken(req, config);
    const user = resolveUserFromToken(db, config, token);
    if (user) {
      logAudit(db, {
        userId: user.id,
        actorEmail: user.email,
        action: 'auth.logout',
        resource: 'auth',
        resourceId: user.id,
        ip: clientIp(req),
      });
    }
    clearSessionCookie(res, config);
    return res.status(204).end();
  });

  router.get('/me', authenticate, (req, res) => {
    return res.json({ user: publicUser(req.user) });
  });

  return router;
}

module.exports = { createAuthRouter };
