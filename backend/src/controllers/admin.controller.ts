import type { Request, Response } from 'express';
import { MatchStatus } from '@prisma/client';
import {
  conductMatchToss,
  listBlockedChatMessages,
  listTeamsWithPlayers,
  updateMatchStatus,
  uploadPlayerImage,
  uploadTeamLogo,
} from '../services/admin.service.js';
import { simulateNextBall } from '../services/match.service.js';
import { BadRequestError } from '../utils/errors.js';
import type {
  BlockedChatQuery,
  ConductTossInput,
  UpdateMatchStatusInput,
} from '../validators/admin.validator.js';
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
  const wsHub = req.app.locals.wsHub as WsHub | undefined;

  if (wsHub) {
    if (match.restarted) {
      wsHub.broadcast(matchId, {
        type: 'match_reset',
        matchId,
        status: match.status,
      });
    } else {
      wsHub.broadcast(matchId, {
        type: 'match_status',
        matchId,
        status: match.status,
      });
    }
  }

  // Return 200 OK immediately; emit the first live delivery asynchronously so slow hosted DB
  // latency never blocks or times out the Save Status response.
  if (status === MatchStatus.live) {
    void simulateNextBall(matchId, { wsHub }).catch(() => {
      // Non-fatal: background simulator will pick up on next tick.
    });
  }

  res.status(200).json({ match });
}

export async function conductTossController(req: Request, res: Response): Promise<void> {
  const matchId = String(req.params.id);
  const body = req.body as ConductTossInput;
  const result = await conductMatchToss(matchId, body);
  const wsHub = req.app.locals.wsHub as WsHub | undefined;

  if (wsHub) {
    wsHub.broadcast(matchId, {
      type: 'toss',
      ...result.toss,
    });
  }

  // Delay the first ball slightly so the 3D coin toss finishes before ball 0.1 drops.
  if (body.startLive) {
    setTimeout(() => {
      void simulateNextBall(matchId, { wsHub }).catch(() => {
        // Non-fatal: background simulator picks up on next tick.
      });
    }, 2800);
  }

  res.status(200).json(result);
}

export async function listBlockedChatController(req: Request, res: Response): Promise<void> {
  const { matchId, limit } = req.query as unknown as BlockedChatQuery;
  const messages = await listBlockedChatMessages(matchId, limit);
  res.status(200).json({ messages });
}
