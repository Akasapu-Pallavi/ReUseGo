import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const configDirectory = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(configDirectory, '../../../.env') });

const isProduction = process.env.NODE_ENV === 'production';
const configuredOrigins = process.env.CLIENT_ORIGINS || process.env.CLIENT_ORIGIN || process.env.CLIENT_URL || '';
const localOrigins = [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174',
];

export const getServerPort = (environment = process.env) =>
  Number(environment.PORT || environment.SERVER_PORT || 5000);

export const serverConfig = Object.freeze({
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction,
  port: getServerPort(),
  mongoUri: process.env.MONGODB_URI || (isProduction ? '' : 'mongodb://127.0.0.1:27017/reusego'),
  jwtSecret: process.env.JWT_SECRET || (isProduction ? '' : 'development-secret-key'),
  clientOrigins: configuredOrigins
    ? configuredOrigins.split(',').map((origin) => origin.trim()).filter(Boolean)
    : isProduction ? [] : localOrigins,
});

export const assertProductionConfiguration = (configuration = serverConfig) => {
  if (!configuration.isProduction) return;

  const missing = [];
  if (!configuration.mongoUri) missing.push('MONGODB_URI');
  if (!configuration.jwtSecret || configuration.jwtSecret.length < 32) missing.push('JWT_SECRET (at least 32 characters)');
  if (!configuration.clientOrigins?.length) missing.push('CLIENT_ORIGIN or CLIENT_ORIGINS');
  else if (configuration.clientOrigins.some((origin) => {
    if (origin.includes('*')) return true;
    try {
      const parsedOrigin = new URL(origin);
      return parsedOrigin.protocol !== 'https:' || parsedOrigin.origin !== origin ||
        Boolean(parsedOrigin.username || parsedOrigin.password);
    } catch {
      return true;
    }
  })) {
    missing.push('CLIENT_ORIGIN or CLIENT_ORIGINS (HTTPS origins only; no paths or wildcards)');
  }
  if (!Number.isInteger(configuration.port) || configuration.port < 1 || configuration.port > 65535) missing.push('PORT or SERVER_PORT');
  if (missing.length) {
    throw new Error(`Missing or invalid production configuration: ${missing.join(', ')}`);
  }
};

export const getJwtSecret = () => {
  if (!serverConfig.jwtSecret) {
    throw new Error('JWT_SECRET must be configured before authentication can start');
  }
  return serverConfig.jwtSecret;
};
