import type { Request, Response } from 'express';
import { MatchStatus } from '@prisma/client';
import {
  listBlockedChatMessages,
  listTeamsWithPlayers,
  updateMatchStatus,
  uploadPlayerImage,
  uploadTeamLogo,
} from '../services/admin.service.js';
import { simulateNextBall } from '../services/match.service.js';
import { BadRequestError } from '../utils/errors.js';
import type { BlockedChatQuery, UpdateMatchStatusInput } from '../validators/admin.validator.js';
import type { WsHub } from '../ws/hub.js';

export async function listTeamsController(_req: Request, res: Response): Promise<void> {
  const teams = await listTeamsWithPlayers();
  res.status(200).json({ teams });
}

export async function uploadPlayerImageController(req: Request, res: Response): Promise<void> {
  if (!req.file) {
    throw new BadRequestError('Image file is required under field name "image"');
  }
  const playerId = Number(req.params.playerId);
  const player = await uploadPlayerImage(playerId, req.file.buffer);
  res.status(200).json({ player });
}

export async function uploadTeamLogoController(req: Request, res: Response): Promise<void> {
  if (!req.file) {
    throw new BadRequestError('Image file is required under field name "image"');
  }
  const teamId = Number(req.params.teamId);
  const team = await uploadTeamLogo(teamId, req.file.buffer);
  res.status(200).json({ team });
}

export async function updateMatchStatusController(req: Request, res: Response): Promise<void> {
  const matchId = String(req.params.id);
  const { status } = req.body as UpdateMatchStatusInput;
  const match = await updateMatchStatus(matchId, status as MatchStatus);

  // Return 200 OK immediately; emit the first live delivery asynchronously so slow hosted DB
  // latency never blocks or times out the Save Status response.
  if (status === MatchStatus.live) {
    const wsHub = req.app.locals.wsHub as WsHub | undefined;
    void simulateNextBall(matchId, { wsHub }).catch(() => {
      // Non-fatal: background simulator will pick up on next tick.
    });
  }

  res.status(200).json({ match });
}

export async function listBlockedChatController(req: Request, res: Response): Promise<void> {
  const { matchId, limit } = req.query as unknown as BlockedChatQuery;
  const messages = await listBlockedChatMessages(matchId, limit);
  res.status(200).json({ messages });
}
