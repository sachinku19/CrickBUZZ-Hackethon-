import { MatchStatus, ModerationStatus } from '@prisma/client';
import { prisma } from '../config/db.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { deleteImage, uploadImageFromBuffer } from './cloudinary.service.js';
import { computeInningsSummary, type EngineBall } from './cricket-engine.service.js';
import { invalidateMatchesCache } from './match.service.js';
import { invalidateNewsCache } from './news.service.js';
import { invalidateRankingsCache } from './rankings.service.js';

export async function listTeamsWithPlayers() {
  return prisma.team.findMany({
    orderBy: { code: 'asc' },
    select: {
      id: true,
      code: true,
      name: true,
      logoUrl: true,
      players: {
        orderBy: { id: 'asc' },
        select: {
          id: true,
          name: true,
          role: true,
          jerseyNumber: true,
          imageUrl: true,
        },
      },
    },
  });
}

export async function uploadPlayerImage(playerId: number, buffer: Buffer) {
  const player = await prisma.player.findUnique({
    where: { id: playerId },
    select: { id: true, imagePublicId: true },
  });
  if (!player) {
    throw new NotFoundError(`Player not found: ${playerId}`);
  }

  const uploaded = await uploadImageFromBuffer(buffer, 'players');

  const updated = await prisma.player.update({
    where: { id: playerId },
    data: {
      imageUrl: uploaded.url,
      imagePublicId: uploaded.publicId,
    },
    select: {
      id: true,
      name: true,
      role: true,
      jerseyNumber: true,
      imageUrl: true,
      teamId: true,
    },
  });

  // Clean up replaced Cloudinary asset in the background (best-effort).
  if (player.imagePublicId) {
    void deleteImage(player.imagePublicId).catch((err: unknown) => {
      logger.warn('cloudinary_delete_failed', {
        publicId: player.imagePublicId,
        error: err instanceof Error ? err.message : String(err),
      });
    });
  }

  return updated;
}

export async function uploadTeamLogo(teamId: number, buffer: Buffer) {
  const team = await prisma.team.findUnique({
    where: { id: teamId },
    select: { id: true, logoPublicId: true },
  });
  if (!team) {
    throw new NotFoundError(`Team not found: ${teamId}`);
  }

  const uploaded = await uploadImageFromBuffer(buffer, 'teams');

  const updated = await prisma.team.update({
    where: { id: teamId },
    data: {
      logoUrl: uploaded.url,
      logoPublicId: uploaded.publicId,
    },
    select: {
      id: true,
      code: true,
      name: true,
      logoUrl: true,
    },
  });

  if (team.logoPublicId) {
    void deleteImage(team.logoPublicId).catch((err: unknown) => {
      logger.warn('cloudinary_delete_failed', {
        publicId: team.logoPublicId,
        error: err instanceof Error ? err.message : String(err),
      });
    });
  }

  return updated;
}

export async function updateMatchStatus(matchId: string, status: MatchStatus) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: {
      id: true,
      status: true,
      currentInnings: true,
      oversPerInnings: true,
      balls: {
        orderBy: { seq: 'asc' },
        select: {
          id: true,
          seq: true,
          innings: true,
          overNumber: true,
          ballInOver: true,
          isLegal: true,
          runsOffBat: true,
          extraRuns: true,
          totalRuns: true,
          extraType: true,
          isWicket: true,
          wicketType: true,
          strikerId: true,
          nonStrikerId: true,
          bowlerId: true,
          dismissedPlayerId: true,
          fielderId: true,
        },
      },
    },
  });
  if (!match) {
    throw new NotFoundError(`Match not found: ${matchId}`);
  }

  let shouldRestart = false;
  if (status === MatchStatus.upcoming) {
    // Switching to Upcoming always resets the fixture to a brand-new match (0/0, Innings 1).
    shouldRestart = true;
  } else if (status === MatchStatus.live) {
    const engineBalls = match.balls as EngineBall[];
    const inn1Summary = computeInningsSummary(1, engineBalls, match.oversPerInnings);
    const targetRuns = match.currentInnings === 2 ? inn1Summary.runs + 1 : undefined;
    const currentSummary = computeInningsSummary(
      match.currentInnings,
      engineBalls,
      match.oversPerInnings,
      targetRuns
    );
    shouldRestart =
      match.status === MatchStatus.completed ||
      (match.currentInnings === 2 && currentSummary.isComplete);
  }

  const updated = await prisma.$transaction(
    async (tx) => {
      if (shouldRestart) {
        // Clear finished match balls so auto-simulation starts fresh immediately,
        // while keeping lastSeq strictly rising forever so WebSockets never stall.
        await tx.ball.deleteMany({ where: { matchId } });
      }

      return tx.match.update({
        where: { id: matchId },
        data: {
          status,
          ...(shouldRestart
            ? {
                currentInnings: 1,
                innings1Summary: null,
                innings2Summary: null,
              }
            : {}),
        },
        select: {
          id: true,
          title: true,
          status: true,
          currentInnings: true,
          lastSeq: true,
          updatedAt: true,
        },
      });
    },
    { maxWait: 10_000, timeout: 20_000 }
  );

  invalidateMatchesCache();
  invalidateNewsCache();
  invalidateRankingsCache();

  return { ...updated, restarted: shouldRestart };
}

export interface ConductTossResult {
  match: {
    id: string;
    title: string;
    status: MatchStatus;
    currentInnings: number;
    lastSeq: number;
    updatedAt: Date;
  };
  toss: {
    matchId: string;
    teamA: { id: number; code: string; name: string; logoUrl: string | null };
    teamB: { id: number; code: string; name: string; logoUrl: string | null };
    winner: { id: number; code: string; name: string; logoUrl: string | null };
    decision: 'bat' | 'bowl';
    battingFirst: { id: number; code: string; name: string; logoUrl: string | null };
    bowlingFirst: { id: number; code: string; name: string; logoUrl: string | null };
    startLive: boolean;
    timestamp: string;
  };
}

export async function conductMatchToss(
  matchId: string,
  options: { winnerTeamId?: number; decision?: 'bat' | 'bowl'; startLive?: boolean }
): Promise<ConductTossResult> {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: {
      id: true,
      title: true,
      status: true,
      _count: { select: { balls: true } },
      teamA: { select: { id: true, code: true, name: true, logoUrl: true } },
      teamB: { select: { id: true, code: true, name: true, logoUrl: true } },
    },
  });
  if (!match) {
    throw new NotFoundError(`Match not found: ${matchId}`);
  }

  // Real cricket rule: toss is only allowed before a match starts (or after completion).
  if (
    (match.status === MatchStatus.live || match.status === MatchStatus.innings_break) &&
    match._count.balls > 0
  ) {
    throw new BadRequestError(
      'Toss is locked while a match is in progress. Set status to "upcoming" first.'
    );
  }

  const winner =
    options.winnerTeamId === match.teamA.id
      ? match.teamA
      : options.winnerTeamId === match.teamB.id
        ? match.teamB
        : Math.random() < 0.5
          ? match.teamA
          : match.teamB;
  const loser = winner.id === match.teamA.id ? match.teamB : match.teamA;
  const decision: 'bat' | 'bowl' =
    options.decision ?? (Math.random() < 0.5 ? 'bat' : 'bowl');
  const startLive = Boolean(options.startLive ?? true);

  const battingFirst = decision === 'bat' ? winner : loser;
  const bowlingFirst = decision === 'bat' ? loser : winner;

  const updated = await prisma.$transaction(
    async (tx) => {
      await tx.ball.deleteMany({ where: { matchId } });
      return tx.match.update({
        where: { id: matchId },
        data: {
          status: startLive ? MatchStatus.live : MatchStatus.upcoming,
          currentInnings: 1,
          innings1BattingTeamId: battingFirst.id,
          innings2BattingTeamId: bowlingFirst.id,
          innings1Summary: null,
          innings2Summary: null,
        },
        select: {
          id: true,
          title: true,
          status: true,
          currentInnings: true,
          lastSeq: true,
          updatedAt: true,
        },
      });
    },
    { maxWait: 10_000, timeout: 20_000 }
  );

  invalidateMatchesCache();
  invalidateNewsCache();
  invalidateRankingsCache();

  return {
    match: updated,
    toss: {
      matchId,
      teamA: match.teamA,
      teamB: match.teamB,
      winner,
      decision,
      battingFirst,
      bowlingFirst,
      startLive,
      timestamp: new Date().toISOString(),
    },
  };
}

export async function listBlockedChatMessages(matchId?: string, limit = 50) {
  const rows = await prisma.chatMessage.findMany({
    where: {
      moderationStatus: ModerationStatus.blocked,
      ...(matchId ? { matchId } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: {
      user: { select: { id: true, name: true, email: true } },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    matchId: row.matchId,
    user: row.user,
    text: row.text,
    reason: row.moderationReason,
    createdAt: row.createdAt.toISOString(),
  }));
}
