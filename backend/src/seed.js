'use strict';

/**
 * Initialise la base avec un compte administrateur, un compte de démonstration
 * et quelques tâches. Idempotent : ne recrée pas les comptes existants.
 *
 * Usage : npm run seed
 */

const { loadConfig } = require('./config');
const { createDatabase } = require('./db');
const { hashPassword } = require('./utils/password');
const { nowIso } = require('./utils/http');

async function ensureUser(db, config, { name, email, password, role }) {
  const existing = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (existing) return { user: existing, created: false };

  const hash = await hashPassword(password, config.bcryptRounds);
  const result = db
    .prepare(
      `INSERT INTO users (name, email, password_hash, role, is_active, created_at)
       VALUES (?, ?, ?, ?, 1, ?)`
    )
    .run(name, email, hash, role, nowIso());
  return {
    user: db.prepare('SELECT * FROM users WHERE id = ?').get(Number(result.lastInsertRowid)),
    created: true,
  };
}

async function seed(config = loadConfig()) {
  const db = createDatabase(config.dbPath);
  const admin = await ensureUser(db, config, {
    name: 'Administrateur SecureTask',
    email: config.adminEmail,
    password: config.adminPassword,
    role: 'admin',
  });
  const demo = await ensureUser(db, config, {
    name: 'Utilisateur Démo',
    email: config.demoEmail,
    password: config.demoPassword,
    role: 'user',
  });

  const taskCount = db.prepare('SELECT COUNT(*) AS count FROM tasks WHERE owner_id = ?').get(admin.user.id).count;
  if (taskCount === 0) {
    const now = new Date();
    const iso = now.toISOString();
    const inDays = (days) => {
      const d = new Date(now.getTime() + days * 86_400_000);
      return d.toISOString().slice(0, 10);
    };
    const samples = [
      {
        title: 'Auditer les règles du pare-feu pfSense',
        description: 'Vérifier les règles de la DMZ, les alias et le journal des blocages.',
        status: 'in_progress',
        priority: 'high',
        due_date: inDays(2),
        owner_id: admin.user.id,
      },
      {
        title: 'Configurer le renouvellement des certificats TLS',
        description: 'Mettre en place certbot et le renouvellement automatique pour le reverse proxy.',
        status: 'todo',
        priority: 'medium',
        due_date: inDays(7),
        owner_id: admin.user.id,
      },
      {
        title: 'Activer la journalisation d’audit applicative',
        description: 'Vérifier que les événements de connexion et les actions d’administration sont bien enregistrés.',
        status: 'done',
        priority: 'medium',
        due_date: inDays(-3),
        owner_id: admin.user.id,
      },
      {
        title: 'Préparer la revue de sécurité trimestrielle',
        description: 'Consolider les inventaires, les scans et les journaux d’audit.',
        status: 'todo',
        priority: 'low',
        due_date: inDays(21),
        owner_id: admin.user.id,
      },
    ];
    const insert = db.prepare(
      `INSERT INTO tasks (title, description, status, priority, due_date, owner_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const task of samples) {
      insert.run(
        task.title,
        task.description,
        task.status,
        task.priority,
        task.due_date,
        task.owner_id,
        iso,
        iso
      );
    }
  }

  if (!config.isTest) {
    console.log(`Base initialisée : ${config.dbPath}`);
    console.log(
      `  Admin : ${config.adminEmail} ${admin.created ? '(créé)' : '(existant)'} — mot de passe local : ${config.adminPassword}`
    );
    console.log(
      `  Démo  : ${config.demoEmail} ${demo.created ? '(créé)' : '(existant)'} — mot de passe local : ${config.demoPassword}`
    );
    console.log('  ⚠️  Comptes de démonstration : à modifier avant tout déploiement réel.');
  }
  db.close();
  return { admin: admin.user, demo: demo.user };
}

if (require.main === module) {
  seed().catch((error) => {
    console.error('Échec de l’initialisation :', error);
    process.exit(1);
  });
}

module.exports = { seed, ensureUser };
