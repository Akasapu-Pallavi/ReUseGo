import mongoose from 'mongoose';
import { serverConfig } from './env.js';
import { logger } from '../utils/logger.js';

export const connectDB = async () => {
  const mongoURI = serverConfig.mongoUri;
  if (!mongoURI) {
    logger.error('mongodb_configuration_missing', { code: 'MONGODB_URI_REQUIRED' });
    return false;
  }

  try {
    const connection = await mongoose.connect(mongoURI, {
      serverSelectionTimeoutMS: 5000,
    });

    logger.info('mongodb_connected');
    return true;
  } catch (error) {
    logger.error('mongodb_connection_failed', { errorType: error.name || 'Error', errorCode: error.code || 'UNKNOWN' });
    return false;
  }
};

export const getDatabaseStatus = () => {
  const state = mongoose.connection.readyState;

  if (state === 1) return 'connected';
  if (state === 2) return 'connecting';
  return 'disconnected';
};
