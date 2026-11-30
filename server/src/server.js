import app from './app.js';
import { connectDB } from './config/db.js';
import { assertProductionConfiguration, serverConfig } from './config/env.js';
import { logger } from './utils/logger.js';

const startDatabaseConnection = async (retryDelayMs = 5000) => {
  const connected = await connectDB();
  if (connected || !serverConfig.mongoUri) return;

  logger.warn('mongodb_retry_scheduled', { retryInMs: retryDelayMs });
  const timer = setTimeout(() => {
    startDatabaseConnection(Math.min(retryDelayMs * 2, 60000)).catch((error) => {
      logger.error('mongodb_retry_failed', { errorType: error.name || 'Error' });
    });
  }, retryDelayMs);
  timer.unref();
};

const startServer = () => {
  assertProductionConfiguration();

  const server = app.listen(serverConfig.port, '0.0.0.0', () => {
    logger.info('server_started', { port: serverConfig.port, environment: serverConfig.nodeEnv });
    startDatabaseConnection().catch((error) => {
      logger.error('mongodb_startup_failed', { errorType: error.name || 'Error' });
    });
  });

  server.on('error', (error) => {
    logger.error('server_listen_failed', {
      errorType: error.name || 'Error',
      errorCode: error.code || 'UNKNOWN',
    });
    process.exitCode = 1;
  });
};

try {
  startServer();
} catch (error) {
  logger.error('server_startup_failed', { errorType: error.name || 'Error', reason: error.message });
  process.exitCode = 1;
}
