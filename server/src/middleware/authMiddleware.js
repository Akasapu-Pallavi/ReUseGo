import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { getJwtSecret } from '../config/env.js';
import { logger } from '../utils/logger.js';

export const protect = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;

  if (!token) {
    return res.status(401).json({
      success: false,
      code: 'AUTHENTICATION_REQUIRED',
      message: 'Authentication required',
      requestId: req.id,
    });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, getJwtSecret());
  } catch (error) {
    logger.warn('authentication_token_rejected', {
      requestId: req.id,
      reason: error.name === 'TokenExpiredError' ? 'expired' : 'malformed_or_invalid',
    });
    return res.status(401).json({
      success: false,
      code: error.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN',
      message: error.name === 'TokenExpiredError' ? 'Authentication token has expired' : 'Authentication token is invalid',
      requestId: req.id,
    });
  }

  try {
    const user = await User.findById(decoded.id).select('-password');
    if (!user) {
      return res.status(401).json({ success: false, code: 'USER_NOT_FOUND', message: 'User not found', requestId: req.id });
    }
    if (user.status !== 'ACTIVE') {
      return res.status(403).json({ success: false, code: 'ACCOUNT_INACTIVE', message: 'Account is not active', requestId: req.id });
    }
    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
};

export const authorizeRoles = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      code: 'AUTHENTICATION_REQUIRED',
      message: 'Authentication required',
      requestId: req.id,
    });
  }

  if (!allowedRoles.includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      code: 'ROLE_FORBIDDEN',
      message: 'You do not have permission to access this resource',
      requestId: req.id,
    });
  }

  next();
};
