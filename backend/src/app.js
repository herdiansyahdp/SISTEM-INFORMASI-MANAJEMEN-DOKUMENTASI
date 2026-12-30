
import { browserSession } from './middlewares/browserSession.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';

import eventsRouter from './routes/events.routes.js';
import healthRouter from './routes/health.routes.js';
import authRouter from './routes/auth.routes.js';
import membersRouter from './routes/members.routes.js';
import assignmentsRouter from './routes/assignments.routes.js';
import eventTasksRouter from './routes/event-tasks.routes.js';
import adminRouter from './routes/admin.routes.js';
import servicesRouter from './routes/services.routes.js';
import equipmentRouter from './routes/equipment.routes.js';
import eventEquipmentRouter from './routes/event-equipment.routes.js';
import dashboardRouter from './routes/dashboard.routes.js';

import { createAuthService } from './services/auth.service.js';
import { createEventService } from './services/event.service.js';
import { createMemberService } from './services/member.service.js';
import { createAssignmentService } from './services/assignment.service.js';
import { createAccountService } from './services/account.service.js';
import { createEventTaskService } from './services/event-task.service.js';
import { createServiceService } from './services/service.service.js';
import { createEquipmentService } from './services/equipment.service.js';
import { createEventEquipmentService } from './services/event-equipment.service.js';
import { createDashboardService } from './services/dashboard.service.js';
import { createLoginRateLimiter } from './middlewares/rateLimit.js';

import { prisma } from './config/prisma.js';
import { env } from './config/env.js';
import { createCorsOptions } from './config/cors.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { createAuthenticate } from './middlewares/authenticate.js';

export function createApp({ prismaClient = prisma, config = env } = {}) {
  const authService = createAuthService({ prisma: prismaClient, env: config });
  const eventService = createEventService({ prisma: prismaClient });
  const memberService = createMemberService({ prisma: prismaClient });
  const assignmentService = createAssignmentService({ prisma: prismaClient });
  const accountService = createAccountService({ prisma: prismaClient });
  const eventTaskService = createEventTaskService({ prisma: prismaClient });
  const serviceService = createServiceService({ prisma: prismaClient });
  const equipmentService = createEquipmentService({ prisma: prismaClient });
  const eventEquipmentService = createEventEquipmentService({ prisma: prismaClient });
  const dashboardService = createDashboardService({ prisma: prismaClient });

  const authenticateMiddleware = createAuthenticate({
    database: prismaClient,
    config,
  });
  const loginRateLimiter = createLoginRateLimiter(config);

  const app = express();

  app.use(helmet());
  app.use(cors(createCorsOptions(config)));
  app.use('/api', browserSession(config));
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', healthRouter({
    prismaClient,
  }));
  app.use('/api/auth', authRouter({
    authService,
    authenticate: authenticateMiddleware,
    loginRateLimiter,
  }));
  app.use('/api/events/:eventId/equipment', eventEquipmentRouter({
    eventEquipmentService,
    authenticate: authenticateMiddleware,
  }));
  app.use('/api/events', eventsRouter({
    eventService,
    authenticate: authenticateMiddleware,
  }));
  app.use('/api/members', membersRouter({
    memberService,
    authenticate: authenticateMiddleware,
  }));
  app.use('/api/assignments', assignmentsRouter({
    assignmentService,
    authenticate: authenticateMiddleware,
  }));
  app.use('/api/event-tasks', eventTasksRouter({
    eventTaskService,
    authenticate: authenticateMiddleware,
  }));
  app.use('/api/admin', adminRouter({
    accountService,
    authenticate: authenticateMiddleware,
  }));
  app.use('/api/services', servicesRouter({
    serviceService,
    authenticate: authenticateMiddleware,
  }));
  app.use('/api/dashboard', dashboardRouter({
    dashboardService,
    authenticate: authenticateMiddleware,
  }));
  app.use('/api/equipment', equipmentRouter({
    equipmentService,
    authenticate: authenticateMiddleware,
  }));

  app.use((_req, res) => res.status(404).json({
    success: false,
    error: { code: 'NOT_FOUND', message: 'Route not found' },
  }));


  app.use(errorHandler);

  return app;
}

const app = createApp();
export default app;
