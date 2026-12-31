'use strict';

function errorHandler(err, req, res, next) {
  // eslint-disable-next-line no-unused-vars
  if (res.headersSent) return next(err);

  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({
      error: 'PayloadTooLarge',
      message: 'Le corps de la requête dépasse la taille autorisée (16 Ko).',
    });
  }

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'InvalidJson', message: 'JSON invalide.' });
  }

  if (
    err &&
    (err.code === 'ERR_SQLITE_ERROR' || err.code === 'SQLITE_CONSTRAINT_UNIQUE') &&
    /UNIQUE constraint failed/i.test(err.message || '')
  ) {
    return res.status(409).json({
      error: 'Conflict',
      message: 'Une ressource avec ces informations existe déjà.',
    });
  }

  const isTest = req.app?.locals?.config?.isTest;
  if (!isTest) {
    console.error('[erreur]', err);
  }
  return res.status(500).json({
    error: 'InternalServerError',
    message: 'Une erreur interne est survenue.',
  });
}

module.exports = { errorHandler };
