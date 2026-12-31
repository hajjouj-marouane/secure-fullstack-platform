'use strict';

const express = require('express');
const { authenticate } = require('../middleware/auth');
const { validateBody } = require('../middleware/validate');
const { taskCreateSchema, taskUpdateSchema } = require('../validation');
const { clientIp, nowIso } = require('../utils/http');
const { publicTask } = require('../utils/serializers');
const { logAudit } = require('../services/audit');

const STATUSES = ['todo', 'in_progress', 'done'];
const PRIORITIES = ['low', 'medium', 'high'];

function computeStats(db, ownerId) {
  const row = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         COALESCE(SUM(CASE WHEN status = 'todo' THEN 1 ELSE 0 END), 0) AS todo,
         COALESCE(SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END), 0) AS in_progress,
         COALESCE(SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END), 0) AS done,
         COALESCE(SUM(CASE WHEN priority = 'high' AND status != 'done' THEN 1 ELSE 0 END), 0) AS high_priority_open
       FROM tasks WHERE owner_id = ?`
    )
    .get(ownerId);
  return {
    total: row.total,
    todo: row.todo,
    inProgress: row.in_progress,
    done: row.done,
    highPriorityOpen: row.high_priority_open,
  };
}

function createTasksRouter() {
  const router = express.Router();
  router.use(authenticate);

  router.get('/', (req, res) => {
    const { db } = req.app.locals;
    const { status, priority, search } = req.query;

    let sql = 'SELECT * FROM tasks WHERE owner_id = ?';
    const params = [req.user.id];

    if (typeof status === 'string' && STATUSES.includes(status)) {
      sql += ' AND status = ?';
      params.push(status);
    }
    if (typeof priority === 'string' && PRIORITIES.includes(priority)) {
      sql += ' AND priority = ?';
      params.push(priority);
    }
    if (typeof search === 'string' && search.trim()) {
      sql += ' AND (title LIKE ? OR description LIKE ?)';
      const pattern = `%${search.trim().slice(0, 80)}%`;
      params.push(pattern, pattern);
    }
    sql += ' ORDER BY updated_at DESC, id DESC';

    const tasks = db.prepare(sql).all(...params).map(publicTask);
    return res.json({ tasks, stats: computeStats(db, req.user.id) });
  });

  router.post('/', validateBody(taskCreateSchema), (req, res) => {
    const { db } = req.app.locals;
    const { title, description, status, priority, dueDate } = req.body;
    const now = nowIso();

    const result = db
      .prepare(
        `INSERT INTO tasks (title, description, status, priority, due_date, owner_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(title, description, status, priority, dueDate, req.user.id, now, now);

    const task = db
      .prepare('SELECT * FROM tasks WHERE id = ?')
      .get(Number(result.lastInsertRowid));

    logAudit(db, {
      userId: req.user.id,
      actorEmail: req.user.email,
      action: 'task.create',
      resource: 'task',
      resourceId: task.id,
      details: { title: task.title, priority: task.priority },
      ip: clientIp(req),
    });

    return res.status(201).json({ task: publicTask(task) });
  });

  router.patch('/:id', validateBody(taskUpdateSchema), (req, res) => {
    const { db } = req.app.locals;
    const taskId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(taskId) || taskId <= 0) {
      return res.status(400).json({ error: 'BadRequest', message: 'Identifiant de tâche invalide.' });
    }

    const existing = db
      .prepare('SELECT * FROM tasks WHERE id = ? AND owner_id = ?')
      .get(taskId, req.user.id);
    if (!existing) {
      return res.status(404).json({ error: 'NotFound', message: 'Tâche introuvable.' });
    }

    const data = req.body;
    const next = {
      title: data.title !== undefined ? data.title : existing.title,
      description: data.description !== undefined ? data.description : existing.description,
      status: data.status !== undefined ? data.status : existing.status,
      priority: data.priority !== undefined ? data.priority : existing.priority,
      due_date: data.dueDate !== undefined ? data.dueDate : existing.due_date,
    };

    db.prepare(
      `UPDATE tasks
       SET title = ?, description = ?, status = ?, priority = ?, due_date = ?, updated_at = ?
       WHERE id = ? AND owner_id = ?`
    ).run(
      next.title,
      next.description,
      next.status,
      next.priority,
      next.due_date,
      nowIso(),
      taskId,
      req.user.id
    );

    const updated = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId);
    logAudit(db, {
      userId: req.user.id,
      actorEmail: req.user.email,
      action: 'task.update',
      resource: 'task',
      resourceId: taskId,
      details: { fields: Object.keys(data) },
      ip: clientIp(req),
    });

    return res.json({ task: publicTask(updated) });
  });

  router.delete('/:id', (req, res) => {
    const { db } = req.app.locals;
    const taskId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(taskId) || taskId <= 0) {
      return res.status(400).json({ error: 'BadRequest', message: 'Identifiant de tâche invalide.' });
    }
    const existing = db
      .prepare('SELECT * FROM tasks WHERE id = ? AND owner_id = ?')
      .get(taskId, req.user.id);
    if (!existing) {
      return res.status(404).json({ error: 'NotFound', message: 'Tâche introuvable.' });
    }

    db.prepare('DELETE FROM tasks WHERE id = ? AND owner_id = ?').run(taskId, req.user.id);
    logAudit(db, {
      userId: req.user.id,
      actorEmail: req.user.email,
      action: 'task.delete',
      resource: 'task',
      resourceId: taskId,
      details: { title: existing.title },
      ip: clientIp(req),
    });
    return res.status(204).end();
  });

  return router;
}

module.exports = { createTasksRouter, computeStats };
