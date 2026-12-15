'use strict';

const AppError = require('../errors/app-error');

module.exports = function notFound(req, _res, next) {
  next(new AppError(`Route ${req.method} ${req.path} was not found.`, {
    statusCode: 404,
    code: 'ROUTE_NOT_FOUND',
  }));
};
