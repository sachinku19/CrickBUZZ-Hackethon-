import type { MatchDetailsResponse, TeamInfo } from '../types/match.ts';

export interface PlayerOfTheMatch {
  playerId: number;
  name: string;
  imageUrl: string | null;
  team: TeamInfo | null;
  batLine: string | null;
  bowlLine: string | null;
  impactScore: number;
  wonMatch: boolean;
}

/**
 * Computes Player of the Match strictly from real batting + bowling figures
 * across both innings, applying a 1.15x boost to players on the winning side.
 */
export function computePlayerOfTheMatch(details: MatchDetailsResponse): PlayerOfTheMatch | null {
  const { match, scoreboard } = details;
  const inn1 = scoreboard.innings1;
  const inn2 = scoreboard.innings2;

  if (inn1.batterStats.length === 0 && inn2.batterStats.length === 0) {
    return null;
  }

  // Resolve team identities for innings 1 and innings 2
  const isInn2Active = match.currentInnings === 2;
  const inn1BatTeam = isInn2Active
    ? (scoreboard.bowlingTeam ?? match.teamA)
    : (scoreboard.battingTeam ?? match.teamA);
  const inn2BatTeam = isInn2Active
    ? (scoreboard.battingTeam ?? match.teamB)
    : (scoreboard.bowlingTeam ?? match.teamB);

  const winnerSide: 1 | 2 | null =
    inn1.runs > inn2.runs ? 1 : inn2.runs > inn1.runs ? 2 : null;

  interface Acc {
    playerId: number;
    name: string;
    imageUrl: string | null;
    team: TeamInfo | null;
    side: 1 | 2;
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    notOut: boolean;
    wickets: number;
    runsConceded: number;
    legalBalls: number;
    overs: string;
    economy: number;
    score: number;
  }

  const map = new Map<number, Acc>();
  const ensure = (
    playerId: number,
    name: string,
    imageUrl: string | null,
    side: 1 | 2,
    team: TeamInfo | null
  ): Acc => {
    let entry = map.get(playerId);
    if (!entry) {
      entry = {
        playerId,
        name,
        imageUrl,
        team,
        side,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        notOut: false,
        wickets: 0,
        runsConceded: 0,
        legalBalls: 0,
        overs: '0.0',
        economy: 0,
        score: 0,
      };
      map.set(playerId, entry);
    }
    return entry;
  };

  // Batting contributions
  for (const [side, inn, team] of [
    [1, inn1, inn1BatTeam],
    [2, inn2, inn2BatTeam],
  ] as const) {
    for (const b of inn.batterStats) {
      const p = ensure(b.playerId, b.name, b.imageUrl, side, team);
      p.runs += b.runs;
      p.balls += b.balls;
      p.fours += b.fours;
      p.sixes += b.sixes;
      p.notOut = !b.isOut;
      let pts = b.runs * 1.15 + b.fours * 2 + b.sixes * 3.5;
      if (b.runs >= 100) pts += 30;
      else if (b.runs >= 50) pts += 15;
      if (b.balls >= 10 && b.strikeRate >= 150) pts += 10;
      p.score += pts;
    }
  }

  // Bowling contributions (team bowling in innings 1 is inn2BatTeam, and vice versa)
  for (const [side, inn, team] of [
    [2, inn1, inn2BatTeam],
    [1, inn2, inn1BatTeam],
  ] as const) {
    for (const b of inn.bowlerStats) {
      const p = ensure(b.playerId, b.name, b.imageUrl, side, team);
      p.wickets += b.wickets;
      p.runsConceded += b.runsConceded;
      p.legalBalls += b.legalBalls;
      p.overs = b.overs;
      p.economy = b.economy;
      let pts = b.wickets * 24;
      if (b.wickets >= 5) pts += 24;
      else if (b.wickets >= 3) pts += 14;
      if (b.legalBalls >= 12 && b.economy <= 6.5) pts += 12;
      else if (b.legalBalls >= 6 && b.economy >= 11) pts -= 8;
      p.score += pts;
    }
  }

  let best: Acc | null = null;
  let bestFinal = -Infinity;

  for (const p of map.values()) {
    const won = winnerSide !== null && p.side === winnerSide;
    const finalScore = p.score * (won ? 1.15 : 1);
    if (finalScore > bestFinal) {
      bestFinal = finalScore;
      best = p;
    }
  }

  if (!best) return null;

  const batLine =
    best.balls > 0 || best.runs > 0
      ? `${best.runs}${best.notOut ? '*' : ''} (${best.balls}b)`
      : null;
  const bowlLine =
    best.legalBalls > 0 || best.wickets > 0
      ? `${best.wickets}/${best.runsConceded} (${best.overs})`
      : null;

  return {
    playerId: best.playerId,
    name: best.name,
    imageUrl: best.imageUrl,
    team: best.team,
    batLine,
    bowlLine,
    impactScore: Math.round(Math.max(0, bestFinal)),
    wonMatch: winnerSide !== null && best.side === winnerSide,
  };
}
