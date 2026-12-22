import { Router } from 'express';
import { isDatabaseReady } from '../config/db.js';
import { getAiHealthStatus } from '../services/ai.service.js';
import { isCloudinaryConfigured } from '../services/cloudinary.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

// Required contract: GET /api/health -> { "status": "ok" }
router.get('/', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

// Readiness probe for MySQL connectivity and optional integrations
router.get(
  '/ready',
  asyncHandler(async (_req, res) => {
    const dbReady = await isDatabaseReady();
    res.status(dbReady ? 200 : 503).json({
      status: dbReady ? 'ready' : 'degraded',
      database: dbReady ? 'connected' : 'disconnected',
      cloudinary: isCloudinaryConfigured() ? 'configured' : 'not_configured',
      ai: getAiHealthStatus(),
    });
  })
);

export default router;
