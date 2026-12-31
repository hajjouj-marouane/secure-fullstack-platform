'use strict';

/**
 * Défense CSRF complémentaire au cookie SameSite=Strict :
 * pour toute requête mutante portant un en-tête Origin, l'origine doit
 * figurer dans la liste blanche ALLOWED_ORIGINS.
 */
function verifyOrigin(config) {
  const allowed = new Set(config.allowedOrigins);
  return (req, res, next) => {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      return next();
    }
    const origin = req.headers.origin;
    if (!origin) {
      // Clients non-navigateurs (curl, tests, sondes) : le cookie SameSite=Strict
      // reste la protection navigateur.
      return next();
    }
    if (!allowed.has(origin)) {
      return res.status(403).json({
        error: 'ForbiddenOrigin',
        message: 'Origine non autorisée pour cette opération.',
      });
    }
    return next();
  };
}

module.exports = { verifyOrigin };
