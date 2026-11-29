import app from './app.js';
import { connectDB } from './config/db.js';
import { assertProductionConfiguration, serverConfig } from './config/env.js';
import { logger } from './utils/logger.js';

const startServer = async () => {
  assertProductionConfiguration();
  const connected = await connectDB();
  if (!connected && serverConfig.isProduction) {
    throw new Error('Backend startup requires a working MongoDB connection');
  }

  app.listen(serverConfig.port, '0.0.0.0', () => {
    logger.info('server_started', { port: serverConfig.port, environment: serverConfig.nodeEnv });
  });
};

startServer().catch((error) => {
  logger.error('server_startup_failed', { errorType: error.name || 'Error', reason: error.message });
  process.exitCode = 1;
});
