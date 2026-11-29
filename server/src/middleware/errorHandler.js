import { logger } from '../utils/logger.js';
import { notifyAdmins } from '../services/notificationService.js';

const notFoundHandler = (req, res, next) => {
  res.status(404).json({
    success: false,
    code: 'ROUTE_NOT_FOUND',
    message: 'The requested API route was not found',
    requestId: req.id,
  });
};

const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || err.status || 500;
  let code = 'INTERNAL_SERVER_ERROR';
  let message = err.message || 'An unexpected server error occurred';

  if (err.code === 11000) {
    statusCode = 409;
    code = 'DUPLICATE_RESOURCE';
    message = 'A record with these details already exists';
  } else if (err.name === 'ValidationError') {
    statusCode = 400;
    code = 'VALIDATION_ERROR';
  } else if (err.name === 'CastError') {
    statusCode = 400;
    code = 'INVALID_IDENTIFIER';
    message = 'A supplied identifier is invalid';
  } else if (err.type === 'entity.parse.failed') {
    statusCode = 400;
    code = 'INVALID_JSON';
    message = 'Request body must contain valid JSON';
  } else if (err.code === 'CORS_ORIGIN_DENIED') {
    statusCode = 403;
    code = 'CORS_ORIGIN_DENIED';
  } else if (statusCode < 500) {
    code = err.code || 'REQUEST_REJECTED';
  }

  if (!Number.isInteger(statusCode) || statusCode < 400 || statusCode > 599) statusCode = 500;
  if (statusCode >= 500) {
    logger.error('request_failed', {
      requestId: req.id,
      method: req.method,
      path: req.path,
      statusCode,
      code,
      errorType: err.name || 'Error',
    });
    void notifyAdmins({
      type: 'OPERATIONAL_EXCEPTION',
      title: 'API operational exception',
      message: `An API operation failed with status ${statusCode}. Request reference: ${req.id || 'unavailable'}.`,
      eventKey: `operational-exception:${req.id || Date.now()}`,
    });
    if (process.env.NODE_ENV === 'production') message = 'An unexpected server error occurred';
  } else {
    logger.warn('request_rejected', { requestId: req.id, method: req.method, path: req.path, statusCode, code });
  }

  res.status(statusCode).json({
    success: false,
    code,
    message,
    requestId: req.id,
    ...(process.env.NODE_ENV === 'production' ? {} : { details: err.details }),
  });
};

export { notFoundHandler, errorHandler };
