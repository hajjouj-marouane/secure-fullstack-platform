'use strict';

const { loadConfig } = require('./config');
const { createDatabase } = require('./db');
const { createApp } = require('./app');

const config = loadConfig();
const db = createDatabase(config.dbPath);
const app = createApp({ db, config });

const server = app.listen(config.port, () => {
  console.log(`[securetask-api] à l'écoute sur http://localhost:${config.port} (${config.env})`);
});

function shutdown(signal) {
  console.log(`[securetask-api] signal ${signal} reçu, arrêt en cours...`);
  server.close(() => {
    try {
      db.close();
    } catch (error) {
      console.error('Erreur lors de la fermeture de la base :', error);
    }
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
