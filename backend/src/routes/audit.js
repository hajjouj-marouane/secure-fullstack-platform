'use strict';

const express = require('express');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { listAuditLogs } = require('../services/audit');

function createAuditRouter() {
  const router = express.Router();
  router.use(authenticate, requireAdmin);

  router.get('/', (req, res) => {
    const { db } = req.app.locals;
    const action = typeof req.query.action === 'string' && req.query.action.trim()
      ? req.query.action.trim().slice(0, 60)
      : null;
    const limit = Number.parseInt(req.query.limit, 10) || 100;
    const result = listAuditLogs(db, { limit, action });
    return res.json(result);
  });

  return router;
}

module.exports = { createAuditRouter };
