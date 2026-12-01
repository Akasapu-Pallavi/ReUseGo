import express from 'express';
import { randomUUID } from 'node:crypto';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import authRoutes from './routes/authRoutes.js';
import customerRoutes from './routes/customerRoutes.js';
import collectorRoutes from './routes/collectorRoutes.js';
import matchingRoutes from './routes/matchingRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import recyclingCenterRoutes from './routes/recyclingCenterRoutes.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { getDatabaseStatus } from './config/db.js';
import { serverConfig } from './config/env.js';

const app = express();
const allowedOrigins = new Set(serverConfig.clientOrigins);

app.set('trust proxy', 1);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) return callback(null, true);
      const error = new Error('Origin is not allowed by CORS');
      error.statusCode = 403;
      error.code = 'CORS_ORIGIN_DENIED';
      return callback(error);
    },
    credentials: true,
  })
);
app.use(helmet());
app.use((req, res, next) => {
  req.id = randomUUID();
  res.setHeader('X-Request-Id', req.id);
  next();
});
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));
if (!serverConfig.isProduction) app.use(morgan('dev'));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: serverConfig.nodeEnv === 'test' ? 10000 : 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'RATE_LIMITED',
    message: 'Too many requests. Please wait a few minutes and try again.',
  },
});

app.use('/api', apiLimiter);

app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    code: 'API_HEALTHY',
    message: 'Backend is running',
    timestamp: new Date().toISOString(),
    database: getDatabaseStatus(),
  });
});

app.get('/api/ready', (req, res) => {
  const database = getDatabaseStatus();
  const ready = database === 'connected';
  res.status(ready ? 200 : 503).json({
    success: ready,
    code: ready ? 'READY' : 'DATABASE_NOT_READY',
    message: ready ? 'API and database are ready' : 'Database connection is not ready',
    database,
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/customer', customerRoutes);
app.use('/api/collector', collectorRoutes);
app.use('/api/matching', matchingRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/recycling-center', recyclingCenterRoutes);

app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Welcome to ReUseGo API',
  });
});

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
