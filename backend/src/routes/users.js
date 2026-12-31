'use strict';

const express = require('express');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { validateBody } = require('../middleware/validate');
const { userUpdateSchema } = require('../validation');
const { clientIp } = require('../utils/http');
const { publicUser } = require('../utils/serializers');
const { logAudit } = require('../services/audit');

function parseUserId(raw) {
  const id = Number.parseInt(raw, 10);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function countOtherActiveAdmins(db, excludedId) {
  return db
    .prepare(
      "SELECT COUNT(*) AS count FROM users WHERE role = 'admin' AND is_active = 1 AND id != ?"
    )
    .get(excludedId).count;
}

function createUsersRouter() {
  const router = express.Router();
  router.use(authenticate, requireAdmin);

  router.get('/', (req, res) => {
    const { db } = req.app.locals;
    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 80) : '';
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 100, 1), 200);

    let rows;
    let total;
    if (search) {
      const pattern = `%${search}%`;
      rows = db
        .prepare(
          `SELECT id, name, email, role, is_active, created_at, last_login_at
           FROM users
           WHERE name LIKE ? OR email LIKE ?
           ORDER BY id DESC LIMIT ?`
        )
        .all(pattern, pattern, limit);
      total = db
        .prepare('SELECT COUNT(*) AS count FROM users WHERE name LIKE ? OR email LIKE ?')
        .get(pattern, pattern).count;
    } else {
      rows = db
        .prepare(
          `SELECT id, name, email, role, is_active, created_at, last_login_at
           FROM users ORDER BY id DESC LIMIT ?`
        )
        .all(limit);
      total = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
    }
    return res.json({ users: rows.map(publicUser), total });
  });

  router.patch('/:id', validateBody(userUpdateSchema), (req, res) => {
    const { db } = req.app.locals;
    const userId = parseUserId(req.params.id);
    if (!userId) {
      return res.status(400).json({ error: 'BadRequest', message: 'Identifiant utilisateur invalide.' });
    }
    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    if (!target) {
      return res.status(404).json({ error: 'NotFound', message: 'Utilisateur introuvable.' });
    }

    const nextRole = req.body.role !== undefined ? req.body.role : target.role;
    const nextActive = req.body.isActive !== undefined ? req.body.isActive : Boolean(target.is_active);

    if (target.id === req.user.id && (nextRole !== 'admin' || !nextActive)) {
      return res.status(400).json({
        error: 'SelfLockout',
        message: 'Vous ne pouvez pas désactiver ou rétrograder votre propre compte administrateur.',
      });
    }

    const removesActiveAdmin = target.role === 'admin' && target.is_active && (nextRole !== 'admin' || !nextActive);
    if (removesActiveAdmin && countOtherActiveAdmins(db, target.id) === 0) {
      return res.status(400).json({
        error: 'LastAdmin',
        message: 'Au moins un administrateur actif doit être conservé.',
      });
    }

    db.prepare('UPDATE users SET role = ?, is_active = ? WHERE id = ?').run(
      nextRole,
      nextActive ? 1 : 0,
      userId
    );
    const updated = db
      .prepare('SELECT id, name, email, role, is_active, created_at, last_login_at FROM users WHERE id = ?')
      .get(userId);

    logAudit(db, {
      userId: req.user.id,
      actorEmail: req.user.email,
      action: 'user.update',
      resource: 'user',
      resourceId: userId,
      details: {
        targetEmail: target.email,
        changes: {
          role: nextRole !== target.role ? { from: target.role, to: nextRole } : undefined,
          isActive:
            nextActive !== Boolean(target.is_active)
              ? { from: Boolean(target.is_active), to: nextActive }
              : undefined,
        },
      },
      ip: clientIp(req),
    });

    return res.json({ user: publicUser(updated) });
  });

  router.delete('/:id', (req, res) => {
    const { db } = req.app.locals;
    const userId = parseUserId(req.params.id);
    if (!userId) {
      return res.status(400).json({ error: 'BadRequest', message: 'Identifiant utilisateur invalide.' });
    }
    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    if (!target) {
      return res.status(404).json({ error: 'NotFound', message: 'Utilisateur introuvable.' });
    }
    if (target.id === req.user.id) {
      return res.status(400).json({
        error: 'SelfDelete',
        message: 'Vous ne pouvez pas supprimer votre propre compte.',
      });
    }
    if (
      target.role === 'admin' &&
      target.is_active &&
      countOtherActiveAdmins(db, target.id) === 0
    ) {
      return res.status(400).json({
        error: 'LastAdmin',
        message: 'Au moins un administrateur actif doit être conservé.',
      });
    }

    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
    logAudit(db, {
      userId: req.user.id,
      actorEmail: req.user.email,
      action: 'user.delete',
      resource: 'user',
      resourceId: userId,
      details: { targetEmail: target.email, targetRole: target.role },
      ip: clientIp(req),
    });
    return res.status(204).end();
  });

  return router;
}

module.exports = { createUsersRouter };
