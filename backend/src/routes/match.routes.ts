import { Router } from 'express';
import { askMatchController } from '../controllers/ask.controller.js';
import { listChatController, postChatController } from '../controllers/chat.controller.js';
import {
  getBallsController,
  getCricketNewsController,
  getExternalMatchesController,
  getMatchController,
  listMatchesController,
  simulateBallController,
} from '../controllers/match.controller.js';
import {
  createPredictionController,
  getLeaderboardController,
  getMyPredictionsController,
} from '../controllers/prediction.controller.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { askQuestionSchema } from '../validators/ask.validator.js';
import { chatQuerySchema, createChatSchema } from '../validators/chat.validator.js';
import {
  ballsQuerySchema,
  matchIdParamSchema,
  simulateBodySchema,
} from '../validators/match.validator.js';
import { createPredictionSchema } from '../validators/prediction.validator.js';

const router = Router();

// Required contract: GET /api/matches
router.get('/', asyncHandler(listMatchesController));

// Optional free external cricket feed (cricketdata.org via CRICKET_DATA_API_KEY)
// Declared BEFORE /:id so Express doesn't treat "external" as a matchId.
router.get('/external/live', asyncHandler(getExternalMatchesController));

// Grounded cricket news & player/team spotlights backed by MySQL data
router.get('/news', asyncHandler(getCricketNewsController));

// Detailed match view with scoreboard + batter/bowler stats
router.get(
  '/:id',
  validateRequest({ params: matchIdParamSchema }),
  asyncHandler(getMatchController)
);

// Required contract: GET /api/matches/:id/balls?since=<seq> -> { "balls": [...] }
router.get(
  '/:id/balls',
  validateRequest({ params: matchIdParamSchema, query: ballsQuerySchema }),
  asyncHandler(getBallsController)
);

// Required contract: POST /api/matches/:id/simulate is admin only
router.post(
  '/:id/simulate',
  authenticate,
  requireRole('admin'),
  validateRequest({ params: matchIdParamSchema, body: simulateBodySchema }),
  asyncHandler(simulateBallController)
);

// Required contract: POST /api/matches/:id/predictions { innings, over, bucket }
router.post(
  '/:id/predictions',
  authenticate,
  validateRequest({ params: matchIdParamSchema, body: createPredictionSchema }),
  asyncHandler(createPredictionController)
);

// Fan's own predictions for this match
router.get(
  '/:id/predictions/me',
  authenticate,
  validateRequest({ params: matchIdParamSchema }),
  asyncHandler(getMyPredictionsController)
);

// Required contract: GET /api/matches/:id/leaderboard
router.get(
  '/:id/leaderboard',
  validateRequest({ params: matchIdParamSchema }),
  asyncHandler(getLeaderboardController)
);

// Fan chat history (approved messages only)
router.get(
  '/:id/chat',
  validateRequest({ params: matchIdParamSchema, query: chatQuerySchema }),
  asyncHandler(listChatController)
);

// Required contract: POST /api/matches/:id/chat { text }
// Rate limit: 5 msgs / 10s (429), AI moderation blocks abuse (422)
router.post(
  '/:id/chat',
  authenticate,
  validateRequest({ params: matchIdParamSchema, body: createChatSchema }),
  asyncHandler(postChatController)
);

// Required contract: POST /api/matches/:id/ask { question } -> { "answer": "..." }
router.post(
  '/:id/ask',
  validateRequest({ params: matchIdParamSchema, body: askQuestionSchema }),
  asyncHandler(askMatchController)
);

export default router;
