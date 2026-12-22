import type { Request, Response } from 'express';
import { fetchExternalLiveMatches } from '../services/external-cricket.service.js';
import { getCricketNews } from '../services/news.service.js';
import {
  getBallsSince,
  getMatchDetails,
  listMatches,
  simulateNextBall,
} from '../services/match.service.js';
import type { BallsQuery, SimulateBody } from '../validators/match.validator.js';
import type { WsHub } from '../ws/hub.js';

export async function listMatchesController(_req: Request, res: Response): Promise<void> {
  const matches = await listMatches();
  res.status(200).json({ matches });
}

export async function getExternalMatchesController(_req: Request, res: Response): Promise<void> {
  const feed = await fetchExternalLiveMatches();
  res.status(200).json(feed);
}

export async function getCricketNewsController(_req: Request, res: Response): Promise<void> {
  const articles = await getCricketNews();
  res.status(200).json({ articles });
}

export async function getMatchController(req: Request, res: Response): Promise<void> {
  const matchId = String(req.params.id);
  const details = await getMatchDetails(matchId);
  res.status(200).json(details);
}

export async function getBallsController(req: Request, res: Response): Promise<void> {
  const matchId = String(req.params.id);
  const { since, limit } = req.query as unknown as BallsQuery;
  const balls = await getBallsSince(matchId, since, limit);
  res.status(200).json({ balls });
}

export async function simulateBallController(req: Request, res: Response): Promise<void> {
  const matchId = String(req.params.id);
  const body = (req.body ?? { count: 1 }) as SimulateBody;
  const wsHub = req.app.locals.wsHub as WsHub | undefined;

  const hasOverride =
    body.runsOffBat !== undefined ||
    body.extraRuns !== undefined ||
    body.extraType !== undefined ||
    body.isWicket !== undefined ||
    body.wicketType !== undefined;

  const outcomeOverride = hasOverride
    ? {
        runsOffBat: body.runsOffBat,
        extraRuns: body.extraRuns,
        extraType: body.extraType,
        isWicket: body.isWicket,
        wicketType: body.wicketType,
      }
    : undefined;

  let lastResult = null;
  for (let i = 0; i < body.count; i += 1) {
    lastResult = await simulateNextBall(matchId, { outcomeOverride, wsHub });
  }

  res.status(201).json(lastResult);
}
