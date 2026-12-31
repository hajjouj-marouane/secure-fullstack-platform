'use strict';

function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at || null,
  };
}

function publicTask(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    priority: row.priority,
    dueDate: row.due_date || null,
    ownerId: row.owner_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function publicAuditLog(row) {
  if (!row) return null;
  let details = null;
  if (row.details) {
    try {
      details = JSON.parse(row.details);
    } catch {
      details = row.details;
    }
  }
  return {
    id: row.id,
    userId: row.user_id,
    actorEmail: row.actor_email,
    action: row.action,
    resource: row.resource,
    resourceId: row.resource_id,
    details,
    ipAddress: row.ip_address,
    createdAt: row.created_at,
  };
}

module.exports = { publicUser, publicTask, publicAuditLog };
