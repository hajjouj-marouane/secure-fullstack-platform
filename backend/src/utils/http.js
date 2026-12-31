'use strict';

function asyncHandler(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function nowIso() {
  return new Date().toISOString();
}

function clientIp(req) {
  return req.ip || req.socket?.remoteAddress || null;
}

module.exports = { asyncHandler, nowIso, clientIp };
