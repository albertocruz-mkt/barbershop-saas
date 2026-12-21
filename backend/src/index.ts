import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import path from 'path';
import pinoHttp from 'pino-http';
import * as Sentry from '@sentry/node';
import logger from './utils/logger';
import { initSocket } from './utils/socket';
import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';

import authRoutes from './routes/auth';
import companiesRoutes from './routes/companies';
import usersRoutes from './routes/users';
import branchesRoutes from './routes/branches';
import professionalsRoutes from './routes/professionals';
import servicesRoutes from './routes/services';
import appointmentsRoutes from './routes/appointments';
import productsRoutes from './routes/products';
import providersRoutes from './routes/providers';
import purchaseOrdersRoutes from './routes/purchase-orders';
import inventoryRoutes from './routes/inventory';
import salesRoutes from './routes/sales';
import clientsRoutes from './routes/clients';
import reportsRoutes from './routes/reports';
import expensesRoutes from './routes/expenses';
import publicRoutes from './routes/public';
import fiscalRoutes from './routes/fiscal';
import superAdminRoutes from './routes/super-admin';
import passwordResetRoutes from './routes/password-reset';
import uploadRoutes from './routes/upload';
import supportRoutes from './routes/support';
import { trialGuard } from './middleware/trialGuard';
import { generalLimiter, authLimiter, bookingLimiter, searchLimiter } from './middleware/rateLimiter';
import { prisma } from './utils/prisma';

const app = express();
const PORT = parseInt(process.env.PORT || '3001', 10);

// Sentry initialization
if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV || 'development',
    tracesSampleRate: 0.1,
  });
  logger.info('Sentry initialized');
}

const corsOrigins = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map((o) => o.trim())
  : ['http://localhost:5173', 'http://localhost:3001'];

app.use(cors({
  origin: corsOrigins,
  credentials: true,
}));
app.use(helmet());
app.use(compression());
app.use(pinoHttp({ logger, autoLogging: process.env.NODE_ENV === 'production' }));
app.use(express.json({ limit: '10mb' }));

// Serve uploaded files
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Sentry request handler (must be before routes)
// In Sentry v8, the request handler is auto-initialized via Sentry.init()

const swaggerSpec = swaggerJsdoc({
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Barbershop SaaS API',
      version: '1.0.0',
      description: 'API para gestión de barberías y salones de belleza',
    },
    servers: [{ url: `http://localhost:${PORT}` }],
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      },
    },
  },
  apis: ['./src/routes/*.ts'],
});

if (process.env.NODE_ENV !== 'production') {
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
}

app.use('/api/auth', authRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/public', generalLimiter, publicRoutes);
app.use('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use(trialGuard);

app.use('/api/companies', companiesRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/branches', branchesRoutes);
app.use('/api/professionals', professionalsRoutes);
app.use('/api/services', servicesRoutes);
app.use('/api/appointments', appointmentsRoutes);
app.use('/api/products', productsRoutes);
app.use('/api/providers', providersRoutes);
app.use('/api/purchase-orders', purchaseOrdersRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/sales', salesRoutes);
app.use('/api/clients', clientsRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/expenses', expensesRoutes);
app.use('/api/fiscal', fiscalRoutes);
app.use('/api/auth', passwordResetRoutes);
app.use('/api/support', supportRoutes);
app.use('/api/super-admin', superAdminRoutes);

// Sentry error handler (must be before other error handlers)
// In Sentry v8, the error handler is auto-initialized via Sentry.init()

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error({ err }, 'Unhandled error');
  res.status(500).json({ error: 'Error interno del servidor' });
});

const server = app.listen(PORT, () => {
  logger.info({ port: PORT }, 'Server running');
  logger.info({ url: `http://localhost:${PORT}/api-docs` }, 'Swagger docs');
});

// Initialize Socket.IO
initSocket(server);

// Graceful shutdown
const shutdown = async (signal: string) => {
  logger.info({ signal }, 'Received signal, shutting down gracefully...');
  server.close(() => {
    logger.info('HTTP server closed');
  });
  try {
    await prisma.$disconnect();
    logger.info('Database disconnected');
  } catch {
    logger.error('Error disconnecting from database');
  }
  process.exit(0);
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

export default app;
