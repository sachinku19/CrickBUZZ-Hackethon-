import { Router } from 'express';
import {
  conductTossController,
  listBlockedChatController,
  listTeamsController,
  updateMatchStatusController,
  uploadPlayerImageController,
  uploadTeamLogoController,
} from '../controllers/admin.controller.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { uploadSingleImage } from '../middleware/upload.js';
import { validateRequest } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  blockedChatQuerySchema,
  conductTossSchema,
  playerIdParamSchema,
  teamIdParamSchema,
  updateMatchStatusSchema,
} from '../validators/admin.validator.js';
import { matchIdParamSchema } from '../validators/match.validator.js';

const router = Router();

// Every admin route requires a valid JWT AND server-verified 'admin' role.
router.use(authenticate, requireRole('admin'));

router.get('/teams', asyncHandler(listTeamsController));

router.post(
  '/players/:playerId/image',
  validateRequest({ params: playerIdParamSchema }),
  uploadSingleImage,
  asyncHandler(uploadPlayerImageController)
);

router.post(
  '/teams/:teamId/logo',
  validateRequest({ params: teamIdParamSchema }),
  uploadSingleImage,
  asyncHandler(uploadTeamLogoController)
);

router.patch(
  '/matches/:id/status',
  validateRequest({ params: matchIdParamSchema, body: updateMatchStatusSchema }),
  asyncHandler(updateMatchStatusController)
);

router.post(
  '/matches/:id/toss',
  validateRequest({ params: matchIdParamSchema, body: conductTossSchema }),
  asyncHandler(conductTossController)
);

router.get(
  '/moderation/blocked',
  validateRequest({ query: blockedChatQuerySchema }),
  asyncHandler(listBlockedChatController)
);

export default router;
