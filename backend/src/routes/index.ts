import { Router } from 'express';
import { createApiRateLimiter } from '../middleware/rateLimit.js';
import adminRouter from './admin.routes.js';
import authRouter from './auth.routes.js';
import healthRouter from './health.routes.js';
import matchRouter from './match.routes.js';
import rankingsRouter from './rankings.routes.js';

const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', createApiRateLimiter(120, 60_000), authRouter);
apiRouter.use('/matches', matchRouter);
apiRouter.use('/rankings', rankingsRouter);
apiRouter.use('/admin', adminRouter);

export default apiRouter;
