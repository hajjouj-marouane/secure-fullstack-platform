'use strict';

const bcrypt = require('bcryptjs');

async function hashPassword(password, rounds) {
  return bcrypt.hash(password, rounds);
}

async function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
}

module.exports = { hashPassword, verifyPassword };
