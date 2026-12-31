'use strict';

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

const { loadConfig } = require('../src/config');
const { createDatabase } = require('../src/db');
const { createApp } = require('../src/app');
const { hashPassword } = require('../src/utils/password');

const STRONG_PASSWORD = 'Str0ng!Passw0rd';
const API_TEST_SECRET = 'test-secret-0123456789abcdef0123456789abcdef';

function setup(overrides = {}) {
  const config = loadConfig({
    NODE_ENV: 'test',
    JWT_SECRET: API_TEST_SECRET,
    BCRYPT_ROUNDS: '4',
    ALLOWED_ORIGINS: 'http://localhost:5173,http://localhost:8080',
    RATE_LIMIT_GLOBAL_MAX: '10000',
    AUTH_RATE_LIMIT_MAX: '10000',
    ...overrides,
  });
  const db = createDatabase(':memory:');
  const app = createApp({ db, config });
  return { app, db, config };
}

let emailCounter = 0;
function uniqueEmail(prefix = 'user') {
  emailCounter += 1;
  return `${prefix}${emailCounter}@example.test`;
}

async function register(agent, overrides = {}) {
  const email = overrides.email || uniqueEmail();
  return agent.post('/api/auth/register').send({
    name: 'Alice Martin',
    email,
    password: STRONG_PASSWORD,
    ...overrides,
  });
}

async function createUserDirectly(db, config, { email, role = 'user', isActive = true, password = STRONG_PASSWORD }) {
  const hash = await hashPassword(password, config.bcryptRounds);
  const result = db
    .prepare(
      `INSERT INTO users (name, email, password_hash, role, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run('Compte Test', email, hash, role, isActive ? 1 : 0, new Date().toISOString());
  return Number(result.lastInsertRowid);
}

describe('API SecureTask — intégration', () => {
  test('health public et en-têtes de sécurité', async () => {
    const { app, db } = setup();
    const res = await request(app).get('/api/health').expect(200);
    assert.equal(res.body.status, 'ok');
    assert.equal(res.headers['x-powered-by'], undefined);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.ok(res.headers['content-security-policy']);
    assert.ok(res.headers['x-frame-options']);
    db.close();
  });

  test('inscription : validation du mot de passe et de l’e-mail', async () => {
    const { app, db } = setup();
    const agent = request.agent(app);

    const weak = await register(agent, { password: 'motdepasse' });
    assert.equal(weak.status, 400);
    assert.equal(weak.body.error, 'ValidationError');
    assert.ok(weak.body.details.some((item) => item.field === 'password'));

    const badEmail = await register(agent, { email: 'pas-un-email' });
    assert.equal(badEmail.status, 400);
    assert.ok(badEmail.body.details.some((item) => item.field === 'email'));
    db.close();
  });

  test('cycle auth : inscription, cookie httpOnly, me, logout, login', async () => {
    const { app, db } = setup();
    const agent = request.agent(app);
    const email = uniqueEmail('cycle');

    const registered = await register(agent, { email });
    assert.equal(registered.status, 201);
    assert.equal(registered.body.user.email, email);
    assert.equal(registered.body.user.role, 'user');
    assert.equal(registered.body.user.isActive, true);
    assert.equal(registered.body.user.passwordHash, undefined);
    assert.equal(registered.body.user.password_hash, undefined);
    const cookie = registered.headers['set-cookie'].join(';');
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Strict/i);

    const me = await agent.get('/api/auth/me').expect(200);
    assert.equal(me.body.user.email, email);

    await agent.post('/api/auth/logout').expect(204);
    await agent.get('/api/auth/me').expect(401);

    await agent.post('/api/auth/login').send({ email, password: 'Mauvais!Passw0rd' }).expect(401);
    const login = await agent
      .post('/api/auth/login')
      .send({ email, password: STRONG_PASSWORD })
      .expect(200);
    assert.equal(login.body.user.email, email);
    assert.ok(login.body.user.lastLoginAt);
    await agent.get('/api/auth/me').expect(200);

    // Doublon insensible à la casse
    const duplicate = await register(request.agent(app), { email: email.toUpperCase() });
    assert.equal(duplicate.status, 409);
    db.close();
  });

  test('tâches : CRUD, statistiques, filtres et isolation entre utilisateurs', async () => {
    const { app, db } = setup();
    const alice = request.agent(app);
    const bob = request.agent(app);
    await register(alice).then((res) => assert.equal(res.status, 201));
    await register(bob).then((res) => assert.equal(res.status, 201));

    await request(app).get('/api/tasks').expect(401);

    const created = await alice
      .post('/api/tasks')
      .send({
        title: 'Auditer pfSense',
        description: 'Vérifier les règles de la DMZ',
        priority: 'high',
        status: 'in_progress',
        dueDate: '2027-01-15',
      })
      .expect(201);
    const taskId = created.body.task.id;
    assert.equal(created.body.task.priority, 'high');
    assert.equal(created.body.task.dueDate, '2027-01-15');

    const second = await alice
      .post('/api/tasks')
      .send({ title: 'Documenter l’API' })
      .expect(201);
    assert.equal(second.body.task.status, 'todo');
    assert.equal(second.body.task.priority, 'medium');

    const list = await alice.get('/api/tasks').expect(200);
    assert.equal(list.body.tasks.length, 2);
    assert.deepEqual(list.body.stats, {
      total: 2,
      todo: 1,
      inProgress: 1,
      done: 0,
      highPriorityOpen: 1,
    });

    const filtered = await alice.get('/api/tasks?status=todo&priority=medium').expect(200);
    assert.equal(filtered.body.tasks.length, 1);
    assert.equal(filtered.body.tasks[0].title, 'Documenter l’API');

    const searched = await alice.get('/api/tasks?search=pfSense').expect(200);
    assert.equal(searched.body.tasks.length, 1);

    const patched = await alice
      .patch(`/api/tasks/${taskId}`)
      .send({ status: 'done', dueDate: null })
      .expect(200);
    assert.equal(patched.body.task.status, 'done');
    assert.equal(patched.body.task.dueDate, null);

    // Bob ne voit ni ne modifie les tâches d'Alice
    const bobList = await bob.get('/api/tasks').expect(200);
    assert.equal(bobList.body.tasks.length, 0);
    await bob.patch(`/api/tasks/${taskId}`).send({ title: 'Piratage' }).expect(404);
    await bob.delete(`/api/tasks/${taskId}`).expect(404);

    await alice.delete(`/api/tasks/${taskId}`).expect(204);
    const afterDelete = await alice.get('/api/tasks').expect(200);
    assert.equal(afterDelete.body.tasks.length, 1);

    // Validation
    await alice.post('/api/tasks').send({ title: '' }).expect(400);
    await alice.post('/api/tasks').send({ title: 'Test', status: 'invalide' }).expect(400);
    await alice.post('/api/tasks').send({ title: 'Test', dueDate: '15/01/2027' }).expect(400);
    await alice.patch(`/api/tasks/${second.body.task.id}`).send({}).expect(400);
    db.close();
  });

  test('RBAC : administration des utilisateurs et journal d’audit', async () => {
    const { app, db, config } = setup();
    const adminEmail = 'admin@example.test';
    const adminId = await createUserDirectly(db, config, { email: adminEmail, role: 'admin' });
    const targetEmail = 'cible@example.test';
    const targetId = await createUserDirectly(db, config, { email: targetEmail });

    const admin = request.agent(app);
    await admin.post('/api/auth/login').send({ email: adminEmail, password: STRONG_PASSWORD }).expect(200);

    const users = await admin.get('/api/users').expect(200);
    assert.equal(users.body.total, 2);
    assert.ok(users.body.users.every((user) => user.password_hash === undefined));

    const updated = await admin
      .patch(`/api/users/${targetId}`)
      .send({ role: 'admin', isActive: false })
      .expect(200);
    assert.equal(updated.body.user.role, 'admin');
    assert.equal(updated.body.user.isActive, false);

    // Un compte désactivé ne peut plus se connecter
    await request(app)
      .post('/api/auth/login')
      .send({ email: targetEmail, password: STRONG_PASSWORD })
      .expect(401);

    // Un utilisateur simple n'accède ni à l'administration ni à l'audit
    const userAgent = request.agent(app);
    const simpleEmail = uniqueEmail('simple');
    await register(userAgent, { email: simpleEmail });
    await userAgent.get('/api/users').expect(403);
    await userAgent.get('/api/audit-logs').expect(403);

    // L'admin ne peut pas se supprimer ni se rétrograder
    await admin.delete(`/api/users/${adminId}`).expect(400);
    await admin.patch(`/api/users/${adminId}`).send({ role: 'user' }).expect(400);
    await admin.patch(`/api/users/${adminId}`).send({ isActive: false }).expect(400);

    // Audit : actions enregistrées et aucune fuite de secret
    const logs = await admin.get('/api/audit-logs?limit=50').expect(200);
    const actions = logs.body.logs.map((log) => log.action);
    assert.ok(actions.includes('user.update'));
    assert.ok(actions.includes('auth.login'));
    assert.ok(logs.body.logs.every((log) => typeof log.actorEmail === 'string'));
    const serialized = JSON.stringify(logs.body);
    assert.equal(serialized.includes(STRONG_PASSWORD), false);
    assert.equal(/password_hash|passwordHash/.test(serialized), false);

    // Suppression d'un utilisateur
    await admin.delete(`/api/users/${targetId}`).expect(204);
    await admin.delete(`/api/users/${targetId}`).expect(404);
    db.close();
  });

  test('protection CSRF par origine, JSON invalide et charge utile trop grande', async () => {
    const { app, db } = setup();
    const agent = request.agent(app);

    const rejected = await agent
      .post('/api/auth/register')
      .set('Origin', 'http://evil.example')
      .send({ name: 'Eve', email: uniqueEmail('eve'), password: STRONG_PASSWORD });
    assert.equal(rejected.status, 403);
    assert.equal(rejected.body.error, 'ForbiddenOrigin');

    const allowed = await agent
      .post('/api/auth/register')
      .set('Origin', 'http://localhost:5173')
      .send({ name: 'Alice', email: uniqueEmail('alice'), password: STRONG_PASSWORD });
    assert.equal(allowed.status, 201);

    const invalidJson = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');
    assert.equal(invalidJson.status, 400);
    assert.equal(invalidJson.body.error, 'InvalidJson');

    const huge = await request(app)
      .post('/api/auth/login')
      .send({ email: 'a@b.test', password: 'x'.repeat(20_000) });
    assert.equal(huge.status, 413);
    db.close();
  });

  test('limitation de débit sur les routes d’authentification', async () => {
    const { app, db } = setup({ AUTH_RATE_LIMIT_MAX: '2' });
    await request(app)
      .post('/api/auth/login')
      .send({ email: 'inconnu@example.test', password: 'Mauvais!Passw0rd' })
      .expect(401);
    await request(app)
      .post('/api/auth/login')
      .send({ email: 'inconnu@example.test', password: 'Mauvais!Passw0rd' })
      .expect(401);
    const limited = await request(app)
      .post('/api/auth/login')
      .send({ email: 'inconnu@example.test', password: 'Mauvais!Passw0rd' });
    assert.equal(limited.status, 429);
    assert.equal(limited.body.error, 'TooManyRequests');
    db.close();
  });

  test('route API inconnue en JSON 404', async () => {
    const { app, db } = setup();
    const res = await request(app).get('/api/inexistant').expect(404);
    assert.equal(res.body.error, 'NotFound');
    db.close();
  });
});
