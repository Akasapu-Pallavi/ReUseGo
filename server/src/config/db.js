import mongoose from 'mongoose';
import { serverConfig } from './env.js';
import { logger } from '../utils/logger.js';

export const getMongoConnectionHint = (error) => {
  const errorCode = error?.code ?? error?.cause?.code;
  const errorCodeName = error?.codeName ?? error?.cause?.codeName;

  if (errorCode === 18 || errorCodeName === 'AuthenticationFailed') {
    return 'Check the Atlas database username and password, and URL-encode special characters in the connection URI.';
  }
  if (['ENOTFOUND', 'ECONNREFUSED', 'ETIMEDOUT', 'ECONNRESET'].includes(errorCode)) {
    return 'Check the Atlas cluster hostname, cluster status, and network access IP allowlist.';
  }
  if (error?.name === 'MongooseServerSelectionError') {
    return 'Atlas servers could not be selected. Check the connection URI, cluster status, and network access IP allowlist.';
  }
  return 'Check the MONGODB_URI format, Atlas database user, and network access IP allowlist.';
};

export const connectDB = async () => {
  const mongoURI = serverConfig.mongoUri;
  if (!mongoURI) {
    logger.error('mongodb_configuration_missing', {
      code: 'MONGODB_URI_REQUIRED',
      hint: 'Set MONGODB_URI in the Render service environment to enable database-backed API operations.',
    });
    return false;
  }

  try {
    const connection = await mongoose.connect(mongoURI, {
      serverSelectionTimeoutMS: 5000,
    });

    logger.info('mongodb_connected');
    return true;
  } catch (error) {
    logger.error('mongodb_connection_failed', {
      errorType: error.name || 'Error',
      errorCode: error.code ?? error.cause?.code ?? 'UNKNOWN',
      hint: getMongoConnectionHint(error),
    });
    return false;
  }
};

export const getDatabaseStatus = () => {
  const state = mongoose.connection.readyState;

  if (state === 1) return 'connected';
  if (state === 2) return 'connecting';
  return 'disconnected';
};
