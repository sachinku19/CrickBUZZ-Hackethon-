import { Prisma, PredictionBucket } from '@prisma/client';
import { prisma } from '../config/db.js';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors.js';
import type { BucketLabel, CreatePredictionInput } from '../validators/prediction.validator.js';

const BUCKET_ORDER: readonly BucketLabel[] = ['0-5', '6-10', '11+'] as const;

export function toPrismaBucket(label: BucketLabel): PredictionBucket {
  switch (label) {
    case '0-5':
      return PredictionBucket.B_0_5;
    case '6-10':
      return PredictionBucket.B_6_10;
    case '11+':
      return PredictionBucket.B_11_PLUS;
  }
}

export function fromPrismaBucket(bucket: PredictionBucket): BucketLabel {
  switch (bucket) {
    case PredictionBucket.B_0_5:
      return '0-5';
    case PredictionBucket.B_6_10:
      return '6-10';
    case PredictionBucket.B_11_PLUS:
      return '11+';
  }
}

export function bucketFromRuns(runs: number): BucketLabel {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function calculatePredictionPoints(predicted: BucketLabel, actualRuns: number): number {
  const actualBucket = bucketFromRuns(actualRuns);
  const diff = Math.abs(BUCKET_ORDER.indexOf(predicted) - BUCKET_ORDER.indexOf(actualBucket));
  if (diff === 0) return 10;
  if (diff === 1) return 3;
  return 0;
}

export interface FormattedPrediction {
  id: number;
  userId: number;
  matchId: string;
  innings: number;
  over: number;
  bucket: BucketLabel;
  actualRuns: number | null;
  pointsAwarded: number | null;
  scoredAt: string | null;
  createdAt: string;
}

export interface ScoredOverSummary {
  matchId: string;
  innings: number;
  over: number;
  actualRuns: number;
  bucket: BucketLabel;
  scoredCount: number;
}

export interface LeaderboardEntry {
  rank: number;
  userId: number;
  name: string;
  avatarUrl: string | null;
  points: number;
  predictionsCount: number;
  exactHits: number;
  closeHits: number;
}

export async function createPrediction(
  userId: number,
  matchId: string,
  input: CreatePredictionInput
): Promise<FormattedPrediction> {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true, currentInnings: true, oversPerInnings: true, status: true },
  });

  if (!match) {
    throw new NotFoundError(`Match not found: ${matchId}`);
  }

  if (input.over > match.oversPerInnings) {
    throw new BadRequestError(`Over must be between 1 and ${match.oversPerInnings}`);
  }

  if (match.status === 'completed' || input.innings < match.currentInnings) {
    throw new ConflictError('Prediction window is closed for this innings');
  }

  // Over locks as soon as its first delivery has been bowled.
  const firstBallInOver = await prisma.ball.findFirst({
    where: {
      matchId,
      innings: input.innings,
      overNumber: input.over,
    },
    select: { id: true },
  });

  if (firstBallInOver) {
    throw new ConflictError(`Predictions are locked: innings ${input.innings} over ${input.over} has already started`);
  }

  try {
    const created = await prisma.prediction.create({
      data: {
        userId,
        matchId,
        innings: input.innings,
        overNumber: input.over,
        bucket: toPrismaBucket(input.bucket),
      },
    });

    return {
      id: created.id,
      userId: created.userId,
      matchId: created.matchId,
      innings: created.innings,
      over: created.overNumber,
      bucket: fromPrismaBucket(created.bucket),
      actualRuns: created.actualRuns,
      pointsAwarded: created.pointsAwarded,
      scoredAt: created.scoredAt ? created.scoredAt.toISOString() : null,
      createdAt: created.createdAt.toISOString(),
    };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new ConflictError('You have already submitted a prediction for this over');
    }
    throw err;
  }
}

/**
 * Scores every unscored prediction for a completed over inside an active DB transaction.
 * Atomic guarantee: either all predictions for the over are scored together with the ball,
 * or the entire transaction rolls back.
 */
export async function scoreCompletedOverInTx(
  tx: Prisma.TransactionClient,
  matchId: string,
  innings: number,
  overNumber: number,
  actualRuns: number
): Promise<ScoredOverSummary> {
  const unscored = await tx.prediction.findMany({
    where: {
      matchId,
      innings,
      overNumber,
      scoredAt: null,
    },
    select: {
      id: true,
      bucket: true,
    },
  });

  const now = new Date();
  for (const pred of unscored) {
    const points = calculatePredictionPoints(fromPrismaBucket(pred.bucket), actualRuns);
    await tx.prediction.update({
      where: { id: pred.id },
      data: {
        actualRuns,
        pointsAwarded: points,
        scoredAt: now,
      },
    });
  }

  return {
    matchId,
    innings,
    over: overNumber,
    actualRuns,
    bucket: bucketFromRuns(actualRuns),
    scoredCount: unscored.length,
  };
}

export async function getUserPredictions(
  userId: number,
  matchId: string
): Promise<FormattedPrediction[]> {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });
  if (!match) {
    throw new NotFoundError(`Match not found: ${matchId}`);
  }

  const rows = await prisma.prediction.findMany({
    where: { userId, matchId },
    orderBy: [{ innings: 'desc' }, { overNumber: 'desc' }],
  });

  return rows.map((p) => ({
    id: p.id,
    userId: p.userId,
    matchId: p.matchId,
    innings: p.innings,
    over: p.overNumber,
    bucket: fromPrismaBucket(p.bucket),
    actualRuns: p.actualRuns,
    pointsAwarded: p.pointsAwarded,
    scoredAt: p.scoredAt ? p.scoredAt.toISOString() : null,
    createdAt: p.createdAt.toISOString(),
  }));
}

export async function getMatchLeaderboard(matchId: string): Promise<LeaderboardEntry[]> {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });
  if (!match) {
    throw new NotFoundError(`Match not found: ${matchId}`);
  }

  const rows = await prisma.$queryRaw<
    Array<{
      userId: number;
      name: string;
      avatarUrl: string | null;
      points: bigint | number | null;
      predictionsCount: bigint | number;
      exactHits: bigint | number | null;
      closeHits: bigint | number | null;
    }>
  >`
    SELECT
      u.id AS userId,
      u.name AS name,
      u.avatar_url AS avatarUrl,
      COALESCE(SUM(p.points_awarded), 0) AS points,
      COUNT(p.id) AS predictionsCount,
      COALESCE(SUM(CASE WHEN p.points_awarded = 10 THEN 1 ELSE 0 END), 0) AS exactHits,
      COALESCE(SUM(CASE WHEN p.points_awarded = 3 THEN 1 ELSE 0 END), 0) AS closeHits
    FROM predictions p
    INNER JOIN users u ON u.id = p.user_id
    WHERE p.match_id = ${matchId}
    GROUP BY u.id, u.name, u.avatar_url
    ORDER BY points DESC, exactHits DESC, closeHits DESC, u.id ASC
    LIMIT 100
  `;

  return rows.map((row, idx) => ({
    rank: idx + 1,
    userId: Number(row.userId),
    name: row.name,
    avatarUrl: row.avatarUrl,
    points: Number(row.points ?? 0),
    predictionsCount: Number(row.predictionsCount ?? 0),
    exactHits: Number(row.exactHits ?? 0),
    closeHits: Number(row.closeHits ?? 0),
  }));
}
