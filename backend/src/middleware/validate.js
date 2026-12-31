'use strict';

function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      return res.status(400).json({
        error: 'ValidationError',
        message: 'Les données fournies sont invalides.',
        details: result.error.issues.map((issue) => ({
          field: issue.path.join('.') || '_',
          message: issue.message,
        })),
      });
    }
    req.body = result.data;
    return next();
  };
}

module.exports = { validateBody };
