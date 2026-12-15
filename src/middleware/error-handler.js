'use strict';

const AppError = require('../errors/app-error');
const logger = require('../utils/logger');

function normalizeError(error) {
  if (error instanceof AppError) return error;
  if (error?.type === 'entity.parse.failed') {
    return new AppError('Request body contains invalid JSON.', { statusCode: 400, code: 'INVALID_JSON' });
  }
  if (error?.type === 'entity.too.large') {
    return new AppError('Request body exceeds the allowed size.', { statusCode: 413, code: 'PAYLOAD_TOO_LARGE' });
  }
  if (error?.name === 'ValidationError') {
    return new AppError('Request data failed validation.', { statusCode: 400, code: 'VALIDATION_ERROR' });
  }
  if (error?.name === 'CastError') {
    return new AppError('A request value has an invalid format.', { statusCode: 400, code: 'INVALID_VALUE' });
  }
  if (error?.code === 11000) {
    return new AppError('A record with those unique values already exists.', { statusCode: 409, code: 'DUPLICATE_RECORD' });
  }
  if (['MongoServerSelectionError', 'MongoNetworkError', 'MongoTopologyClosedError', 'MongoNotConnectedError'].includes(error?.name)) {
    return new AppError('A required service is temporarily unavailable.', { statusCode: 503, code: 'SERVICE_UNAVAILABLE', cause: error });
  }
  return new AppError('An unexpected error occurred.', { statusCode: 500, code: 'INTERNAL_ERROR', cause: error });
}

module.exports = function errorHandler(error, req, res, _next) {
  const normalized = normalizeError(error);
  if (normalized.statusCode >= 500) {
    logger.error('request_failed', {
      requestId: req.requestId,
      errorName: error?.name || 'Error',
      errorCode: typeof error?.code === 'string' || typeof error?.code === 'number' ? error.code : undefined,
    });
  }
  if (res.headersSent) return res.end();
  const response = { error: { code: normalized.code, message: normalized.message, requestId: req.requestId } };
  return res.status(normalized.statusCode).json(response);
};

module.exports.normalizeError = normalizeError;
