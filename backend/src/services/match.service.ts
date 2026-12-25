import { MatchStatus, type Ball, type ExtraType, type WicketType } from '@prisma/client';
import { prisma } from '../config/db.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import type { WsHub } from '../ws/hub.js';
import {
  generateBallCommentary,
  generateInningsSummary,
  type GroundedBatterStat,
  type GroundedBowlerStat,
} from './ai.service.js';
import {
  computeInningsSummary,
  computeMatchResultText,
  deriveNextDeliveryContext,
  isLegalDelivery,
  pickSimulatedOutcome,
  type DeliveryOutcome,
  type EngineBall,
  type EnginePlayer,
  type InningsSummary,
} from './cricket-engine.service.js';
import {
  scoreCompletedOverInTx,
  type ScoredOverSummary,
} from './prediction.service.js';
import { invalidateNewsCache } from './news.service.js';
import { invalidateRankingsCache } from './rankings.service.js';

export interface FormattedBall {
  id: number;
  matchId: string;
  seq: number;
  innings: number;
  over: number;
  ballInOver: number;
  isLegal: boolean;
  runsOffBat: number;
  extraRuns: number;
  totalRuns: number;
  extraType: ExtraType;
  isWicket: boolean;
  wicketType: WicketType | null;
  striker: { id: number; name: string; imageUrl: string | null };
  nonStriker: { id: number; name: string; imageUrl: string | null };
  bowler: { id: number; name: string; imageUrl: string | null };
  commentary: string | null;
  createdAt: string;
}

export interface ScoreboardView {
  matchId: string;
  status: MatchStatus;
  currentInnings: number;
  lastSeq: number;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  battingTeam: { id: number; code: string; name: string; logoUrl: string | null } | null;
  bowlingTeam: { id: number; code: string; name: string; logoUrl: string | null } | null;
  target: number | null;
  resultText: string | null;
  innings1: InningsSummary;
  innings2: InningsSummary;
}

type BallWithPlayers = Ball & {
  striker: { id: number; name: string; imageUrl: string | null };
  nonStriker: { id: number; name: string; imageUrl: string | null };
  bowler: { id: number; name: string; imageUrl: string | null };
};

function formatBall(ball: BallWithPlayers): FormattedBall {
  return {
    id: ball.id,
    matchId: ball.matchId,
    seq: ball.seq,
    innings: ball.innings,
    over: ball.overNumber,
    ballInOver: ball.ballInOver,
    isLegal: ball.isLegal,
    runsOffBat: ball.runsOffBat,
    extraRuns: ball.extraRuns,
    totalRuns: ball.totalRuns,
    extraType: ball.extraType,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType,
    striker: ball.striker,
    nonStriker: ball.nonStriker,
    bowler: ball.bowler,
    commentary: ball.commentary,
    createdAt: ball.createdAt.toISOString(),
  };
}

const ENGINE_BALL_SELECT = {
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
} as const;

type SelectedEngineBall = Pick<Ball, keyof typeof ENGINE_BALL_SELECT>;

function toEngineBall(ball: SelectedEngineBall): EngineBall {
  return {
    id: ball.id,
    seq: ball.seq,
    innings: ball.innings,
    overNumber: ball.overNumber,
    ballInOver: ball.ballInOver,
    isLegal: ball.isLegal,
    runsOffBat: ball.runsOffBat,
    extraRuns: ball.extraRuns,
    totalRuns: ball.totalRuns,
    extraType: ball.extraType,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType,
    strikerId: ball.strikerId,
    nonStrikerId: ball.nonStrikerId,
    bowlerId: ball.bowlerId,
    dismissedPlayerId: ball.dismissedPlayerId,
    fielderId: ball.fielderId,
  };
}

function formatDismissalText(
  wicketType: WicketType | null,
  bowlerName: string | null,
  fielderName: string | null
): string | null {
  if (!wicketType) return null;
  const b = bowlerName ?? 'bowler';
  switch (wicketType) {
    case 'bowled':
      return `b ${b}`;
    case 'lbw':
      return `lbw b ${b}`;
    case 'hit_wicket':
      return `hit wicket b ${b}`;
    case 'caught':
      return fielderName
        ? fielderName === b
          ? `c & b ${b}`
          : `c ${fielderName} b ${b}`
        : `caught b ${b}`;
    case 'stumped':
      return fielderName ? `st ${fielderName} b ${b}` : `st b ${b}`;
    case 'run_out':
      return fielderName ? `run out (${fielderName})` : 'run out';
    default:
      return `b ${b}`;
  }
}

function buildScoreboard(
  match: {
    id: string;
    status: MatchStatus;
    currentInnings: number;
    lastSeq: number;
    oversPerInnings: number;
    teamA: { id: number; code: string; name: string; logoUrl: string | null };
    teamB: { id: number; code: string; name: string; logoUrl: string | null };
    innings1BattingTeamId: number | null;
    innings2BattingTeamId: number | null;
  },
  balls: SelectedEngineBall[]
): ScoreboardView {
  const engineBalls = balls.map(toEngineBall);
  const innings1 = computeInningsSummary(1, engineBalls, match.oversPerInnings);
  const target = match.currentInnings === 2 ? innings1.runs + 1 : null;
  const innings2 = computeInningsSummary(2, engineBalls, match.oversPerInnings, target ?? undefined);
  const active = match.currentInnings === 2 ? innings2 : innings1;

  const teamById = new Map([
    [match.teamA.id, match.teamA],
    [match.teamB.id, match.teamB],
  ]);

  const inn1TeamId = match.innings1BattingTeamId ?? match.teamA.id;
  const inn2TeamId = match.innings2BattingTeamId ?? match.teamB.id;
  const activeBattingId = match.currentInnings === 2 ? inn2TeamId : inn1TeamId;
  const battingTeam = teamById.get(activeBattingId) ?? null;
  const bowlingTeam =
    activeBattingId === match.teamA.id ? match.teamB : match.teamA;

  const resultText = computeMatchResultText(
    innings1,
    innings2,
    teamById.get(inn1TeamId)?.name ?? match.teamA.name,
    teamById.get(inn2TeamId)?.name ?? match.teamB.name,
    match.currentInnings,
    match.oversPerInnings
  );

  return {
    matchId: match.id,
    status: match.status,
    currentInnings: match.currentInnings,
    lastSeq: match.lastSeq,
    runs: active.runs,
    wickets: active.wickets,
    legalBalls: active.legalBalls,
    overs: active.overs,
    runRate: active.runRate,
    battingTeam,
    bowlingTeam,
    target,
    resultText,
    innings1,
    innings2,
  };
}

type MatchListItem = {
  id: string;
  title: string;
  format: string;
  oversPerInnings: number;
  status: MatchStatus;
  currentInnings: number;
  lastSeq: number;
  isDemo: boolean;
  teamA: { id: number; code: string; name: string; logoUrl: string | null };
  teamB: { id: number; code: string; name: string; logoUrl: string | null };
  scoreboard: {
    runs: number;
    wickets: number;
    overs: string;
    runRate: number;
    battingTeam: { id: number; code: string; name: string; logoUrl: string | null } | null;
    bowlingTeam: { id: number; code: string; name: string; logoUrl: string | null } | null;
    target: number | null;
    resultText: string | null;
    innings1: { teamId: number; runs: number; wickets: number; overs: string; legalBalls: number };
    innings2: { teamId: number; runs: number; wickets: number; overs: string; legalBalls: number };
  };
};

const MATCHES_CACHE_TTL_MS = 4_000;
let matchesCache: { data: MatchListItem[]; expiresAt: number } | null = null;
let inFlightMatches: Promise<MatchListItem[]> | null = null;

export function invalidateMatchesCache(): void {
  matchesCache = null;
}

export async function listMatches(): Promise<MatchListItem[]> {
  const now = Date.now();
  if (matchesCache && matchesCache.expiresAt > now) {
    return matchesCache.data;
  }
  if (inFlightMatches) {
    return inFlightMatches;
  }

  inFlightMatches = (async () => {
    const matches = await prisma.match.findMany({
      orderBy: [{ isDemo: 'desc' }, { createdAt: 'desc' }],
      include: {
        teamA: { select: { id: true, code: true, name: true, logoUrl: true } },
        teamB: { select: { id: true, code: true, name: true, logoUrl: true } },
        balls: { orderBy: { seq: 'asc' }, select: ENGINE_BALL_SELECT },
      },
    });

    const data: MatchListItem[] = matches.map((match) => {
      const scoreboard = buildScoreboard(match, match.balls);
      const innings1TeamId = match.innings1BattingTeamId ?? match.teamA.id;
      const innings2TeamId = match.innings2BattingTeamId ?? match.teamB.id;
      return {
        id: match.id,
        title: match.title,
        format: match.format,
        oversPerInnings: match.oversPerInnings,
        status: match.status,
        currentInnings: match.currentInnings,
        lastSeq: match.lastSeq,
        isDemo: match.isDemo,
        teamA: match.teamA,
        teamB: match.teamB,
        scoreboard: {
          runs: scoreboard.runs,
          wickets: scoreboard.wickets,
          overs: scoreboard.overs,
          runRate: scoreboard.runRate,
          battingTeam: scoreboard.battingTeam,
          bowlingTeam: scoreboard.bowlingTeam,
          target: scoreboard.target,
          resultText: scoreboard.resultText,
          innings1: {
            teamId: innings1TeamId,
            runs: scoreboard.innings1.runs,
            wickets: scoreboard.innings1.wickets,
            overs: scoreboard.innings1.overs,
            legalBalls: scoreboard.innings1.legalBalls,
          },
          innings2: {
            teamId: innings2TeamId,
            runs: scoreboard.innings2.runs,
            wickets: scoreboard.innings2.wickets,
            overs: scoreboard.innings2.overs,
            legalBalls: scoreboard.innings2.legalBalls,
          },
        },
      };
    });

    matchesCache = { data, expiresAt: Date.now() + MATCHES_CACHE_TTL_MS };
    return data;
  })().finally(() => {
    inFlightMatches = null;
  });

  return inFlightMatches;
}

function enrichInningsSummary(summary: InningsSummary, playerMap: Map<number, EnginePlayer>) {
  return {
    ...summary,
    batterStats: summary.batterStats.map((s) => ({
      ...s,
      name: playerMap.get(s.playerId)?.name ?? `Player #${s.playerId}`,
      imageUrl: playerMap.get(s.playerId)?.imageUrl ?? null,
      dismissalText: s.isOut
        ? formatDismissalText(
            s.dismissalType,
            s.dismissedByBowlerId ? playerMap.get(s.dismissedByBowlerId)?.name ?? null : null,
            s.dismissalFielderId ? playerMap.get(s.dismissalFielderId)?.name ?? null : null
          )
        : null,
    })),
    bowlerStats: summary.bowlerStats.map((s) => ({
      ...s,
      name: playerMap.get(s.playerId)?.name ?? `Player #${s.playerId}`,
      imageUrl: playerMap.get(s.playerId)?.imageUrl ?? null,
    })),
  };
}

export async function getMatchDetails(matchId: string) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: {
      teamA: {
        select: {
          id: true,
          code: true,
          name: true,
          logoUrl: true,
          players: {
            orderBy: { id: 'asc' },
            select: { id: true, name: true, role: true, jerseyNumber: true, imageUrl: true },
          },
        },
      },
      teamB: {
        select: {
          id: true,
          code: true,
          name: true,
          logoUrl: true,
          players: {
            orderBy: { id: 'asc' },
            select: { id: true, name: true, role: true, jerseyNumber: true, imageUrl: true },
          },
        },
      },
      balls: {
        orderBy: { seq: 'asc' },
        include: {
          striker: { select: { id: true, name: true, imageUrl: true } },
          nonStriker: { select: { id: true, name: true, imageUrl: true } },
          bowler: { select: { id: true, name: true, imageUrl: true } },
        },
      },
    },
  });

  if (!match) {
    throw new NotFoundError(`Match not found: ${matchId}`);
  }

  const scoreboard = buildScoreboard(match, match.balls);
  const playerMap = new Map<number, EnginePlayer>();
  for (const p of [...match.teamA.players, ...match.teamB.players]) {
    playerMap.set(p.id, p);
  }

  const enrichStats = (summary: InningsSummary) => enrichInningsSummary(summary, playerMap);

  return {
    match: {
      id: match.id,
      title: match.title,
      format: match.format,
      oversPerInnings: match.oversPerInnings,
      status: match.status,
      currentInnings: match.currentInnings,
      lastSeq: match.lastSeq,
      isDemo: match.isDemo,
      teamA: match.teamA,
      teamB: match.teamB,
      innings1Summary: match.innings1Summary,
      innings2Summary: match.innings2Summary,
    },
    scoreboard: {
      ...scoreboard,
      innings1: enrichStats(scoreboard.innings1),
      innings2: enrichStats(scoreboard.innings2),
    },
    recentBalls: match.balls.slice(-18).reverse().map(formatBall),
  };
}

export async function getBallsSince(
  matchId: string,
  since: number,
  limit = 200
): Promise<FormattedBall[]> {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });

  if (!match) {
    throw new NotFoundError(`Match not found: ${matchId}`);
  }

  const balls = await prisma.ball.findMany({
    where: {
      matchId,
      seq: { gt: since },
    },
    orderBy: { seq: 'asc' },
    take: limit,
    include: {
      striker: { select: { id: true, name: true, imageUrl: true } },
      nonStriker: { select: { id: true, name: true, imageUrl: true } },
      bowler: { select: { id: true, name: true, imageUrl: true } },
    },
  });

  return balls.map(formatBall);
}

export async function simulateNextBall(
  matchId: string,
  options: {
    outcomeOverride?: Partial<DeliveryOutcome>;
    wsHub?: WsHub;
  } = {}
): Promise<{
  ball: FormattedBall;
  scoreboard: ScoreboardView;
  looped: boolean;
  scoredOver: ScoredOverSummary | null;
}> {
  const result = await prisma.$transaction(async (tx) => {
    // Atomic row-level lock & read via MySQL FOR UPDATE inside the transaction
    // so concurrent admin /simulate calls + background timer never collide on seq.
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM matches WHERE id = ${matchId} FOR UPDATE
    `;
    if (locked.length === 0) {
      throw new NotFoundError(`Match not found: ${matchId}`);
    }

    const match = await tx.match.findUnique({
      where: { id: matchId },
      include: {
        teamA: {
          select: {
            id: true,
            code: true,
            name: true,
            logoUrl: true,
            players: {
              orderBy: { id: 'asc' },
              select: { id: true, name: true, role: true, jerseyNumber: true, imageUrl: true },
            },
          },
        },
        teamB: {
          select: {
            id: true,
            code: true,
            name: true,
            logoUrl: true,
            players: {
              orderBy: { id: 'asc' },
              select: { id: true, name: true, role: true, jerseyNumber: true, imageUrl: true },
            },
          },
        },
        balls: { orderBy: { seq: 'asc' } },
      },
    });

    if (!match) {
      throw new NotFoundError(`Match not found: ${matchId}`);
    }

    const innings1TeamId = match.innings1BattingTeamId ?? match.teamA.id;
    const innings2TeamId = match.innings2BattingTeamId ?? match.teamB.id;

    const getTeamPlayers = (teamId: number) =>
      teamId === match.teamA.id ? match.teamA.players : match.teamB.players;

    const currentBatId = match.currentInnings === 2 ? innings2TeamId : innings1TeamId;
    const currentBowlId = currentBatId === match.teamA.id ? match.teamB.id : match.teamA.id;

    const engineBalls = match.balls.map(toEngineBall);
    const inn1Summary = computeInningsSummary(1, engineBalls, match.oversPerInnings);
    const targetRuns = match.currentInnings === 2 ? inn1Summary.runs + 1 : undefined;

    const summary = computeInningsSummary(
      match.currentInnings,
      engineBalls,
      match.oversPerInnings,
      targetRuns
    );

    const willSwitchInnings = summary.isComplete && match.currentInnings === 1;
    const willResetLoop = summary.isComplete && match.currentInnings === 2 && match.isDemo;

    if (match.status === MatchStatus.completed || (summary.isComplete && match.currentInnings === 2 && !match.isDemo)) {
      throw new BadRequestError('Match is already completed');
    }

    const nextBatId = willSwitchInnings
      ? innings2TeamId
      : willResetLoop
        ? innings1TeamId
        : currentBatId;
    const nextBowlId = nextBatId === match.teamA.id ? match.teamB.id : match.teamA.id;

    const context = deriveNextDeliveryContext(
      match.currentInnings,
      engineBalls,
      getTeamPlayers(nextBatId),
      getTeamPlayers(nextBowlId),
      match.oversPerInnings,
      match.isDemo,
      targetRuns
    );

    let activeBalls = match.balls;
    if (context.resetMatchLoop) {
      // Clear previous loop's deliveries while keeping match.lastSeq STRICTLY rising forever!
      // Reconnecting clients holding an older seq never stall or miss new balls.
      await tx.ball.deleteMany({ where: { matchId } });
      activeBalls = [];
    }

    const nextBatTeam = nextBatId === match.teamA.id ? match.teamA : match.teamB;
    const nextBowlTeam = nextBowlId === match.teamA.id ? match.teamA : match.teamB;
    const freshInnings = willSwitchInnings || willResetLoop;
    const simTarget = context.innings === 2 ? targetRuns ?? (willSwitchInnings ? summary.runs + 1 : undefined) : undefined;

    const override = options.outcomeOverride;
    const outcome: DeliveryOutcome = override
      ? {
          runsOffBat: override.runsOffBat ?? 0,
          extraRuns: override.extraRuns ?? 0,
          extraType: override.extraType ?? 'none',
          isWicket: override.isWicket ?? false,
          wicketType: override.isWicket ? override.wicketType ?? 'caught' : null,
        }
      : pickSimulatedOutcome(Math.random, {
          battingTeamCode: nextBatTeam.code,
          bowlingTeamCode: nextBowlTeam.code,
          innings: context.innings,
          targetRuns: simTarget,
          currentRuns: freshInnings ? 0 : summary.runs,
          currentWickets: freshInnings ? 0 : summary.wickets,
          legalBalls: freshInnings ? 0 : summary.legalBalls,
          maxOvers: match.oversPerInnings,
        });

    const nextSeq = match.lastSeq + 1;
    const isLegal = isLegalDelivery(outcome.extraType);
    const totalRuns = outcome.runsOffBat + outcome.extraRuns;
    const resolvedWicketType = outcome.isWicket ? outcome.wicketType ?? 'caught' : null;

    // Assign a real fielder from the bowling squad for catches, stumpings, and run-outs.
    let fielderId: number | null = null;
    if (outcome.isWicket && resolvedWicketType) {
      const fieldingSquad = getTeamPlayers(nextBowlId);
      if (resolvedWicketType === 'stumped') {
        const keeper = fieldingSquad.find((p) => p.role === 'wicket_keeper') ?? fieldingSquad[0];
        fielderId = keeper?.id ?? null;
      } else if (resolvedWicketType === 'caught' || resolvedWicketType === 'run_out') {
        const candidate = fieldingSquad[Math.floor(Math.random() * fieldingSquad.length)];
        fielderId = candidate?.id ?? null;
      }
    }

    const createdBall = await tx.ball.create({
      data: {
        matchId,
        seq: nextSeq,
        innings: context.innings,
        overNumber: context.overNumber,
        ballInOver: context.ballInOver,
        isLegal,
        runsOffBat: outcome.runsOffBat,
        extraRuns: outcome.extraRuns,
        totalRuns,
        extraType: outcome.extraType,
        isWicket: outcome.isWicket,
        wicketType: resolvedWicketType,
        strikerId: context.strikerId,
        nonStrikerId: context.nonStrikerId,
        bowlerId: context.bowlerId,
        dismissedPlayerId: outcome.isWicket ? context.strikerId : null,
        fielderId,
      },
      include: {
        striker: { select: { id: true, name: true, imageUrl: true } },
        nonStriker: { select: { id: true, name: true, imageUrl: true } },
        bowler: { select: { id: true, name: true, imageUrl: true } },
      },
    });

    const updatedBalls = [...activeBalls, createdBall];
    const updatedEngineBalls = updatedBalls.map(toEngineBall);
    const postTarget =
      context.innings === 2
        ? computeInningsSummary(1, updatedEngineBalls, match.oversPerInnings).runs + 1
        : undefined;

    const postSummary = computeInningsSummary(
      context.innings,
      updatedEngineBalls,
      match.oversPerInnings,
      postTarget
    );

    const overJustCompleted =
      (isLegal && postSummary.legalBalls % 6 === 0) || postSummary.isComplete;

    let scoredOver: ScoredOverSummary | null = null;
    if (overJustCompleted) {
      const overRuns = updatedBalls
        .filter((b) => b.innings === context.innings && b.overNumber === context.overNumber)
        .reduce((sum, b) => sum + b.totalRuns, 0);

      scoredOver = await scoreCompletedOverInTx(
        tx,
        matchId,
        context.innings,
        context.overNumber,
        overRuns
      );
    }

    const nextStatus =
      postSummary.isComplete && context.innings === 2 && !match.isDemo
        ? MatchStatus.completed
        : postSummary.isComplete && context.innings === 1
          ? MatchStatus.innings_break
          : MatchStatus.live;

    const updatedMatch = await tx.match.update({
      where: { id: matchId },
      data: {
        lastSeq: nextSeq,
        currentInnings: context.innings,
        status: nextStatus,
      },
      select: {
        id: true,
        status: true,
        currentInnings: true,
        lastSeq: true,
        oversPerInnings: true,
        innings1BattingTeamId: true,
        innings2BattingTeamId: true,
      },
    });

    const formatted = formatBall(createdBall);
    const scoreboard = buildScoreboard(
      {
        ...updatedMatch,
        teamA: match.teamA,
        teamB: match.teamB,
      },
      updatedBalls
    );

    const playerMap = new Map<number, EnginePlayer>();
    const playerNameById = new Map<number, string>();
    for (const p of [...match.teamA.players, ...match.teamB.players]) {
      playerMap.set(p.id, p);
      playerNameById.set(p.id, p.name);
    }

    const enrichedScoreboard = {
      ...scoreboard,
      innings1: enrichInningsSummary(scoreboard.innings1, playerMap),
      innings2: enrichInningsSummary(scoreboard.innings2, playerMap),
      inn1TeamId: updatedMatch.innings1BattingTeamId ?? match.teamA.id,
      inn2TeamId: updatedMatch.innings2BattingTeamId ?? match.teamB.id,
    };

    return {
      ball: formatted,
      scoreboard: enrichedScoreboard,
      looped: context.resetMatchLoop,
      scoredOver,
      playerNames: Object.fromEntries(playerNameById),
    };
  });

  invalidateMatchesCache();
  invalidateNewsCache();
  invalidateRankingsCache();

  // Broadcast strictly AFTER MySQL transaction commits.
  // Include full atomic innings1/innings2 stats so clients update EVERY number
  // (score, overs, CRR, batters, bowlers, card, scorecard) in the exact same frame.
  if (options.wsHub) {
    options.wsHub.broadcast(matchId, {
      type: 'ball',
      ...result.ball,
      looped: result.looped,
      scoreboard: {
        runs: result.scoreboard.runs,
        wickets: result.scoreboard.wickets,
        legalBalls: result.scoreboard.legalBalls,
        overs: result.scoreboard.overs,
        runRate: result.scoreboard.runRate,
        currentInnings: result.scoreboard.currentInnings,
        status: result.scoreboard.status,
        lastSeq: result.scoreboard.lastSeq,
        target: result.scoreboard.target,
        resultText: result.scoreboard.resultText,
        battingTeam: result.scoreboard.battingTeam,
        bowlingTeam: result.scoreboard.bowlingTeam,
        inn1TeamId: result.scoreboard.inn1TeamId,
        inn2TeamId: result.scoreboard.inn2TeamId,
        innings1: result.scoreboard.innings1,
        innings2: result.scoreboard.innings2,
      },
    });

    if (result.scoredOver) {
      options.wsHub.broadcast(matchId, {
        type: 'over_scored',
        ...result.scoredOver,
      });
    }
  }

  // Non-blocking async AI commentary (M6a) — NEVER delays the live feed.
  if (!process.env.NODE_ENV || process.env.NODE_ENV !== 'test') {
    const emittedBall = result.ball;
    void generateBallCommentary({
      innings: emittedBall.innings,
      over: emittedBall.over,
      ballInOver: emittedBall.ballInOver,
      bowlerName: emittedBall.bowler.name,
      strikerName: emittedBall.striker.name,
      runsOffBat: emittedBall.runsOffBat,
      extraRuns: emittedBall.extraRuns,
      totalRuns: emittedBall.totalRuns,
      extraType: emittedBall.extraType,
      isWicket: emittedBall.isWicket,
      wicketType: emittedBall.wicketType,
    })
      .then(async (commentary) => {
        const updated = await prisma.ball.updateMany({
          where: { id: emittedBall.id },
          data: { commentary },
        });
        if (updated.count > 0 && options.wsHub) {
          options.wsHub.broadcast(matchId, {
            type: 'commentary',
            matchId,
            seq: emittedBall.seq,
            commentary,
          });
        }
      })
      .catch((err: unknown) => {
        logger.warn('commentary_generation_failed', {
          matchId,
          seq: emittedBall.seq,
          error: err instanceof Error ? err.message : String(err),
        });
      });

    // G2: Non-blocking 3-highlight innings summary when an innings ends.
    const activeSummary =
      result.scoreboard.currentInnings === 2
        ? result.scoreboard.innings2
        : result.scoreboard.innings1;

    if (activeSummary.isComplete) {
      const battingTeamName = result.scoreboard.battingTeam?.name ?? 'Batting team';
      const topBatter = [...activeSummary.batterStats].sort(
        (a, b) => b.runs - a.runs || a.balls - b.balls
      )[0];
      const topBowler = [...activeSummary.bowlerStats].sort(
        (a, b) => b.wickets - a.wickets || a.economy - b.economy
      )[0];

      const topBatterGrounded: GroundedBatterStat | null = topBatter
        ? {
            name: result.playerNames[topBatter.playerId] ?? `Player #${topBatter.playerId}`,
            runs: topBatter.runs,
            balls: topBatter.balls,
            fours: topBatter.fours,
            sixes: topBatter.sixes,
            strikeRate: topBatter.strikeRate,
            isOut: topBatter.isOut,
          }
        : null;
      const topBowlerGrounded: GroundedBowlerStat | null = topBowler
        ? {
            name: result.playerNames[topBowler.playerId] ?? `Player #${topBowler.playerId}`,
            overs: topBowler.overs,
            runsConceded: topBowler.runsConceded,
            wickets: topBowler.wickets,
            economy: topBowler.economy,
          }
        : null;

      void generateInningsSummary(
        activeSummary.innings,
        battingTeamName,
        activeSummary.runs,
        activeSummary.wickets,
        activeSummary.overs,
        topBatterGrounded,
        topBowlerGrounded
      )
        .then(async (summary) => {
          await prisma.match.update({
            where: { id: matchId },
            data:
              activeSummary.innings === 1
                ? { innings1Summary: summary }
                : { innings2Summary: summary },
          });
          options.wsHub?.broadcast(matchId, {
            type: 'innings_summary',
            matchId,
            innings: activeSummary.innings,
            summary,
          });
        })
        .catch((err: unknown) => {
          logger.warn('innings_summary_failed', {
            matchId,
            innings: activeSummary.innings,
            error: err instanceof Error ? err.message : String(err),
          });
        });
    }
  }

  return result;
}
