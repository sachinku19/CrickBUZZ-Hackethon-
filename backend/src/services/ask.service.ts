import { answerMatchQuestion, type GroundedBatterStat, type GroundedBowlerStat, type GroundedMatchSnapshot } from './ai.service.js';
import { getMatchDetails } from './match.service.js';

export function buildGroundedSnapshot(
  details: Awaited<ReturnType<typeof getMatchDetails>>
): GroundedMatchSnapshot {
  const { match, scoreboard, recentBalls } = details;
  const activeInnings =
    match.currentInnings === 2 ? scoreboard.innings2 : scoreboard.innings1;

  const batters: GroundedBatterStat[] = activeInnings.batterStats.map((b) => ({
    name: b.name,
    runs: b.runs,
    balls: b.balls,
    fours: b.fours,
    sixes: b.sixes,
    strikeRate: b.strikeRate,
    isOut: b.isOut,
  }));

  const bowlers: GroundedBowlerStat[] = activeInnings.bowlerStats.map((b) => ({
    name: b.name,
    overs: b.overs,
    runsConceded: b.runsConceded,
    wickets: b.wickets,
    economy: b.economy,
  }));

  const topScorer =
    batters.length > 0
      ? [...batters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0] ?? null
      : null;

  const leadingWicketTaker =
    bowlers.length > 0
      ? [...bowlers].sort((a, b) => b.wickets - a.wickets || a.economy - b.economy)[0] ?? null
      : null;

  const totalFours = batters.reduce((sum, b) => sum + b.fours, 0);
  const totalSixes = batters.reduce((sum, b) => sum + b.sixes, 0);
  const latestBall = recentBalls[0];
  const lastBallSummary = latestBall
    ? latestBall.commentary ??
      `${Math.max(0, latestBall.over - 1)}.${latestBall.ballInOver} ${latestBall.bowler.name} to ${latestBall.striker.name}: ${latestBall.totalRuns} run(s)${latestBall.isWicket ? ` (WICKET: ${latestBall.wicketType})` : ''}`
    : null;

  return {
    matchId: match.id,
    title: match.title,
    status: match.status,
    currentInnings: match.currentInnings,
    battingTeam: scoreboard.battingTeam?.name ?? 'Unknown',
    bowlingTeam: scoreboard.bowlingTeam?.name ?? 'Unknown',
    runs: scoreboard.runs,
    wickets: scoreboard.wickets,
    overs: scoreboard.overs,
    runRate: scoreboard.runRate,
    totalBallsRecorded: activeInnings.legalBalls + recentBalls.filter((b) => !b.isLegal).length,
    totalFours,
    totalSixes,
    topScorer,
    leadingWicketTaker,
    batters,
    bowlers,
    lastBallSummary,
    innings1Score: {
      runs: scoreboard.innings1.runs,
      wickets: scoreboard.innings1.wickets,
      overs: scoreboard.innings1.overs,
    },
    innings2Score: {
      runs: scoreboard.innings2.runs,
      wickets: scoreboard.innings2.wickets,
      overs: scoreboard.innings2.overs,
    },
  };
}

export async function askTheMatch(
  matchId: string,
  question: string
): Promise<{ answer: string; source: 'llm' | 'grounded_engine' | 'refused' }> {
  const details = await getMatchDetails(matchId);
  const snapshot = buildGroundedSnapshot(details);
  return answerMatchQuestion(question, snapshot);
}
