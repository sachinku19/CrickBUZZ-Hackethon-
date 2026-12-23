import { Router } from 'express';
import { getRankingsController } from '../controllers/rankings.controller.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.get('/', asyncHandler(getRankingsController));

export default router;
