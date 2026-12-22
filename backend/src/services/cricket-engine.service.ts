import type { ExtraType, WicketType } from '@prisma/client';

export interface EnginePlayer {
  id: number;
  name: string;
  role: string;
  jerseyNumber: number | null;
  imageUrl: string | null;
}

export interface EngineBall {
  id?: number;
  seq: number;
  innings: number;
  overNumber: number;
  ballInOver: number;
  isLegal: boolean;
  runsOffBat: number;
  extraRuns: number;
  totalRuns: number;
  extraType: ExtraType;
  isWicket: boolean;
  wicketType: WicketType | null;
  strikerId: number;
  nonStrikerId: number;
  bowlerId: number;
  dismissedPlayerId: number | null;
  fielderId?: number | null;
}

export interface BatterStats {
  playerId: number;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
  dismissalType: WicketType | null;
  dismissedByBowlerId: number | null;
  dismissalFielderId: number | null;
}

export interface BowlerStats {
  playerId: number;
  legalBalls: number;
  overs: string;
  runsConceded: number;
  wickets: number;
  economy: number;
}

export interface InningsSummary {
  innings: number;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  completedOvers: number;
  currentOverNumber: number;
  runRate: number;
  isComplete: boolean;
  currentStrikerId: number | null;
  currentNonStrikerId: number | null;
  currentBowlerId: number | null;
  dismissedPlayerIds: number[];
  batterStats: BatterStats[];
  bowlerStats: BowlerStats[];
}

export interface DeliveryOutcome {
  runsOffBat: number;
  extraRuns: number;
  extraType: ExtraType;
  isWicket: boolean;
  wicketType: WicketType | null;
}

export interface NextDeliveryContext {
  innings: number;
  overNumber: number;
  ballInOver: number;
  strikerId: number;
  nonStrikerId: number;
  bowlerId: number;
  switchInnings: boolean;
  resetMatchLoop: boolean;
}

export function isLegalDelivery(extraType: ExtraType): boolean {
  return extraType !== 'wide' && extraType !== 'no_ball';
}

export function formatOvers(legalBalls: number): string {
  const safeBalls = Math.max(0, legalBalls);
  const completed = Math.floor(safeBalls / 6);
  const remainder = safeBalls % 6;
  return `${completed}.${remainder}`;
}

export function calculateRunRate(totalRuns: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((totalRuns * 6) / legalBalls).toFixed(2));
}

function shouldRotateStrike(outcome: {
  runsOffBat: number;
  extraRuns: number;
  extraType: ExtraType;
}): boolean {
  // Runs run between the wickets determine strike rotation:
  // - Normal / no_ball: runsOffBat
  // - bye / leg_bye: extraRuns
  // - wide: extraRuns beyond the 1-run penalty (extraRuns - 1)
  if (outcome.extraType === 'bye' || outcome.extraType === 'leg_bye') {
    return outcome.extraRuns % 2 === 1;
  }
  if (outcome.extraType === 'wide') {
    return Math.max(0, outcome.extraRuns - 1) % 2 === 1;
  }
  return outcome.runsOffBat % 2 === 1;
}

export function computeInningsSummary(
  innings: number,
  balls: EngineBall[],
  oversPerInnings: number,
  targetRuns?: number
): InningsSummary {
  const inningsBalls = balls
    .filter((b) => b.innings === innings)
    .sort((a, b) => a.seq - b.seq);

  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;

  const batterMap = new Map<number, BatterStats>();
  const bowlerMap = new Map<number, BowlerStats>();
  const dismissedSet = new Set<number>();

  let currentStrikerId: number | null = null;
  let currentNonStrikerId: number | null = null;
  let currentBowlerId: number | null = null;

  function ensureBatter(playerId: number): BatterStats {
    let stats = batterMap.get(playerId);
    if (!stats) {
      stats = {
        playerId,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        isOut: false,
        dismissalType: null,
        dismissedByBowlerId: null,
        dismissalFielderId: null,
      };
      batterMap.set(playerId, stats);
    }
    return stats;
  }

  function ensureBowler(playerId: number): BowlerStats {
    let stats = bowlerMap.get(playerId);
    if (!stats) {
      stats = {
        playerId,
        legalBalls: 0,
        overs: '0.0',
        runsConceded: 0,
        wickets: 0,
        economy: 0,
      };
      bowlerMap.set(playerId, stats);
    }
    return stats;
  }

  for (const ball of inningsBalls) {
    runs += ball.totalRuns;
    if (ball.isLegal) {
      legalBalls += 1;
    }

    const batter = ensureBatter(ball.strikerId);
    ensureBatter(ball.nonStrikerId);
    // Cricket law: wides are not credited as balls faced by the batter.
    if (ball.extraType !== 'wide') {
      batter.balls += 1;
    }
    batter.runs += ball.runsOffBat;
    if (ball.runsOffBat === 4) batter.fours += 1;
    if (ball.runsOffBat === 6) batter.sixes += 1;

    const bowler = ensureBowler(ball.bowlerId);
    if (ball.isLegal) {
      bowler.legalBalls += 1;
    }
    // Byes and leg-byes are NOT charged to the bowler.
    if (ball.extraType !== 'bye' && ball.extraType !== 'leg_bye') {
      bowler.runsConceded += ball.totalRuns;
    }

    if (ball.isWicket) {
      wickets += 1;
      const outId = ball.dismissedPlayerId ?? ball.strikerId;
      dismissedSet.add(outId);
      const outBatter = ensureBatter(outId);
      outBatter.isOut = true;
      outBatter.dismissalType = ball.wicketType ?? 'caught';
      outBatter.dismissedByBowlerId = ball.bowlerId;
      outBatter.dismissalFielderId = ball.fielderId ?? null;
      if (ball.wicketType !== 'run_out') {
        bowler.wickets += 1;
      }
    }

    currentStrikerId = ball.strikerId;
    currentNonStrikerId = ball.nonStrikerId;
    currentBowlerId = ball.bowlerId;

    // Advance strike at the end of the ball
    if (shouldRotateStrike(ball)) {
      const tmp = currentStrikerId;
      currentStrikerId = currentNonStrikerId;
      currentNonStrikerId = tmp;
    }

    // Swap ends at the end of every completed over
    if (ball.isLegal && legalBalls % 6 === 0) {
      const tmp = currentStrikerId;
      currentStrikerId = currentNonStrikerId;
      currentNonStrikerId = tmp;
    }
  }

  for (const batter of batterMap.values()) {
    batter.strikeRate =
      batter.balls > 0 ? Number(((batter.runs * 100) / batter.balls).toFixed(2)) : 0;
  }

  for (const bowler of bowlerMap.values()) {
    bowler.overs = formatOvers(bowler.legalBalls);
    bowler.economy = calculateRunRate(bowler.runsConceded, bowler.legalBalls);
  }

  const completedOvers = Math.floor(legalBalls / 6);
  const targetChased =
    innings === 2 && targetRuns !== undefined && targetRuns > 0 && runs >= targetRuns;
  const isComplete = wickets >= 10 || legalBalls >= oversPerInnings * 6 || targetChased;
  const currentOverNumber = Math.min(oversPerInnings, completedOvers + 1);

  return {
    innings,
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    completedOvers,
    currentOverNumber,
    runRate: calculateRunRate(runs, legalBalls),
    isComplete,
    currentStrikerId,
    currentNonStrikerId,
    currentBowlerId,
    dismissedPlayerIds: Array.from(dismissedSet),
    batterStats: Array.from(batterMap.values()),
    bowlerStats: Array.from(bowlerMap.values()),
  };
}

function getBowlerPool(players: EnginePlayer[]): EnginePlayer[] {
  const specialists = players.filter((p) => p.role === 'bowler' || p.role === 'all_rounder');
  return specialists.length >= 2 ? specialists : players;
}

export function computeMatchResultText(
  innings1: InningsSummary,
  innings2: InningsSummary,
  innings1TeamName: string,
  innings2TeamName: string,
  currentInnings: number,
  oversPerInnings: number
): string | null {
  if (currentInnings !== 2) return null;

  const target = innings1.runs + 1;
  const ballsRemaining = Math.max(0, oversPerInnings * 6 - innings2.legalBalls);

  if (innings2.runs >= target) {
    const wicketsLeft = Math.max(1, 10 - innings2.wickets);
    return `${innings2TeamName} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? '' : 's'}`;
  }

  if (innings2.isComplete) {
    if (innings2.runs === innings1.runs) {
      return 'Match tied';
    }
    const margin = innings1.runs - innings2.runs;
    return `${innings1TeamName} won by ${margin} run${margin === 1 ? '' : 's'}`;
  }

  const runsNeeded = target - innings2.runs;
  return `${innings2TeamName} need ${runsNeeded} run${runsNeeded === 1 ? '' : 's'} in ${ballsRemaining} ball${ballsRemaining === 1 ? '' : 's'}`;
}

export function deriveNextDeliveryContext(
  currentInnings: number,
  allBalls: EngineBall[],
  battingPlayers: EnginePlayer[],
  bowlingPlayers: EnginePlayer[],
  oversPerInnings: number,
  isDemo: boolean,
  targetRuns?: number
): NextDeliveryContext {
  const summary = computeInningsSummary(currentInnings, allBalls, oversPerInnings, targetRuns);

  let targetInnings = currentInnings;
  let switchInnings = false;
  let resetMatchLoop = false;

  if (summary.isComplete) {
    if (currentInnings === 1) {
      targetInnings = 2;
      switchInnings = true;
    } else if (isDemo) {
      targetInnings = 1;
      resetMatchLoop = true;
    } else {
      throw new Error('Match is already completed');
    }
  }

  // If switching innings or looping demo match, pick fresh openers and first bowler.
  if (switchInnings || resetMatchLoop) {
    const opener1 = battingPlayers[0];
    const opener2 = battingPlayers[1];
    const bowlerPool = getBowlerPool(bowlingPlayers);
    const bowler = bowlerPool[0];
    if (!opener1 || !opener2 || !bowler) {
      throw new Error('Teams must have at least 2 batters and 1 bowler');
    }

    return {
      innings: targetInnings,
      overNumber: 1,
      ballInOver: 1,
      strikerId: opener1.id,
      nonStrikerId: opener2.id,
      bowlerId: bowler.id,
      switchInnings,
      resetMatchLoop,
    };
  }

  // Fresh innings with zero deliveries
  if (summary.legalBalls === 0 && !summary.currentStrikerId) {
    const opener1 = battingPlayers[0];
    const opener2 = battingPlayers[1];
    const bowlerPool = getBowlerPool(bowlingPlayers);
    const bowler = bowlerPool[0];
    if (!opener1 || !opener2 || !bowler) {
      throw new Error('Teams must have at least 2 batters and 1 bowler');
    }

    return {
      innings: targetInnings,
      overNumber: 1,
      ballInOver: 1,
      strikerId: opener1.id,
      nonStrikerId: opener2.id,
      bowlerId: bowler.id,
      switchInnings: false,
      resetMatchLoop: false,
    };
  }

  const dismissedSet = new Set(summary.dismissedPlayerIds);
  let strikerId = summary.currentStrikerId ?? battingPlayers[0]!.id;
  let nonStrikerId = summary.currentNonStrikerId ?? battingPlayers[1]!.id;

  const findNextBatter = (): number => {
    const candidate = battingPlayers.find(
      (p) => !dismissedSet.has(p.id) && p.id !== strikerId && p.id !== nonStrikerId
    );
    return candidate ? candidate.id : strikerId;
  };

  if (dismissedSet.has(strikerId)) {
    strikerId = findNextBatter();
  }
  if (dismissedSet.has(nonStrikerId)) {
    nonStrikerId = findNextBatter();
  }

  const completedOvers = Math.floor(summary.legalBalls / 6);
  const overNumber = completedOvers + 1;
  const ballInOver = (summary.legalBalls % 6) + 1;

  const bowlerPool = getBowlerPool(bowlingPlayers);
  const bowler = bowlerPool[completedOvers % bowlerPool.length]!;

  return {
    innings: targetInnings,
    overNumber,
    ballInOver,
    strikerId,
    nonStrikerId,
    bowlerId: bowler.id,
    switchInnings: false,
    resetMatchLoop: false,
  };
}

export function pickSimulatedOutcome(rng: () => number = Math.random): DeliveryOutcome {
  const roll = rng();

  if (roll < 0.28) return { runsOffBat: 0, extraRuns: 0, extraType: 'none', isWicket: false, wicketType: null };
  if (roll < 0.60) return { runsOffBat: 1, extraRuns: 0, extraType: 'none', isWicket: false, wicketType: null };
  if (roll < 0.72) return { runsOffBat: 2, extraRuns: 0, extraType: 'none', isWicket: false, wicketType: null };
  if (roll < 0.74) return { runsOffBat: 3, extraRuns: 0, extraType: 'none', isWicket: false, wicketType: null };
  if (roll < 0.85) return { runsOffBat: 4, extraRuns: 0, extraType: 'none', isWicket: false, wicketType: null };
  if (roll < 0.90) return { runsOffBat: 6, extraRuns: 0, extraType: 'none', isWicket: false, wicketType: null };
  if (roll < 0.93) return { runsOffBat: 0, extraRuns: 1, extraType: 'wide', isWicket: false, wicketType: null };
  if (roll < 0.95) return { runsOffBat: 0, extraRuns: 1, extraType: 'no_ball', isWicket: false, wicketType: null };
  if (roll < 0.96) return { runsOffBat: 0, extraRuns: 1, extraType: 'leg_bye', isWicket: false, wicketType: null };

  const wickets: WicketType[] = ['bowled', 'caught', 'lbw', 'stumped', 'run_out'];
  const wicketType = wickets[Math.floor(rng() * wickets.length)] ?? 'caught';
  return { runsOffBat: 0, extraRuns: 0, extraType: 'none', isWicket: true, wicketType };
}
