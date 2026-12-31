'use strict';

const { nowIso } = require('../utils/http');
const { publicAuditLog } = require('../utils/serializers');

/**
 * Enregistre un événement d'audit. Ne jamais y passer de mot de passe,
 * de hash ou de jeton.
 */
function logAudit(db, entry) {
  const {
    userId = null,
    actorEmail = null,
    action,
    resource,
    resourceId = null,
    details = null,
    ip = null,
  } = entry;

  const serializedDetails =
    details === null || details === undefined
      ? null
      : typeof details === 'string'
        ? details
        : JSON.stringify(details);

  db.prepare(
    `INSERT INTO audit_logs
       (user_id, actor_email, action, resource, resource_id, details, ip_address, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    userId,
    actorEmail,
    action,
    resource,
    resourceId === null || resourceId === undefined ? null : String(resourceId),
    serializedDetails,
    ip,
    nowIso()
  );
}

function listAuditLogs(db, { limit = 100, action = null } = {}) {
  const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 100, 1), 200);
  let rows;
  let total;
  if (action) {
    rows = db
      .prepare(
        `SELECT * FROM audit_logs WHERE action LIKE ? ORDER BY id DESC LIMIT ?`
      )
      .all(`${action}%`, safeLimit);
    total = db
      .prepare(`SELECT COUNT(*) AS count FROM audit_logs WHERE action LIKE ?`)
      .get(`${action}%`).count;
  } else {
    rows = db.prepare(`SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?`).all(safeLimit);
    total = db.prepare(`SELECT COUNT(*) AS count FROM audit_logs`).get().count;
  }
  return { logs: rows.map(publicAuditLog), total };
}

module.exports = { logAudit, listAuditLogs };
