import type { Request, Response } from 'express';
import {
  createPrediction,
  getMatchLeaderboard,
  getUserPredictions,
} from '../services/prediction.service.js';
import { UnauthorizedError } from '../utils/errors.js';
import type { CreatePredictionInput } from '../validators/prediction.validator.js';

export async function createPredictionController(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new UnauthorizedError('Authentication required');
  }
  const matchId = String(req.params.id);
  const prediction = await createPrediction(
    req.user.id,
    matchId,
    req.body as CreatePredictionInput
  );
  res.status(201).json({ prediction });
}

export async function getMyPredictionsController(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new UnauthorizedError('Authentication required');
  }
  const matchId = String(req.params.id);
  const predictions = await getUserPredictions(req.user.id, matchId);
  res.status(200).json({ predictions });
}

export async function getLeaderboardController(req: Request, res: Response): Promise<void> {
  const matchId = String(req.params.id);
  const leaderboard = await getMatchLeaderboard(matchId);
  res.status(200).json({ leaderboard });
}
