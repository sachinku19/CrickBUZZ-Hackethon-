import { MatchFormat, MatchStatus } from '@prisma/client';
import { prisma } from '../config/db.js';

export interface TeamBrief {
  id: number;
  code: string;
  name: string;
  logoUrl: string | null;
}

export interface TeamLeaderRef {
  playerId: number;
  name: string;
  imageUrl: string | null;
  valueLabel: string;
}

export interface TeamMatchResult {
  matchId: string;
  matchTitle: string;
  format: string;
  outcome: 'W' | 'L' | 'T';
  opponent: TeamBrief;
  teamScore: string;
  opponentScore: string;
  resultText: string;
  completedAt: string;
}

export interface TeamRankingEntry {
  rank: number;
  team: TeamBrief;
  squadCount: number;
  played: number;
  liveCount: number;
  upcomingCount: number;
  wins: number;
  losses: number;
  ties: number;
  winPct: number;
  points: number;
  runsFor: number;
  oversFor: string;
  runsAgainst: number;
  oversAgainst: string;
  nrr: number;
  rating: number;
  form: Array<'W' | 'L' | 'T'>;
  results: TeamMatchResult[];
  totalRunsScored: number;
  totalWicketsTaken: number;
  bestBatter: TeamLeaderRef | null;
  bestBowler: TeamLeaderRef | null;
}

export interface PlayerCareerEntry {
  rank: number;
  playerId: number;
  name: string;
  role: string;
  jerseyNumber: number | null;
  imageUrl: string | null;
  team: TeamBrief;
  matches: number;
  // Batting career
  battingInnings: number;
  runs: number;
  ballsFaced: number;
  highestScore: number;
  highestNotOut: boolean;
  dismissals: number;
  notOuts: number;
  battingAvg: number;
  strikeRate: number;
  fours: number;
  sixes: number;
  fifties: number;
  hundreds: number;
  battingRating: number;
  // Bowling career
  bowlingInnings: number;
  legalBallsBowled: number;
  oversBowled: string;
  runsConceded: number;
  wickets: number;
  bestWickets: number;
  bestRuns: number;
  bestFigures: string;
  economy: number;
  bowlingAvg: number;
  bowlingStrikeRate: number;
  threeWickets: number;
  bowlingRating: number;
  // Combined all-rounder rating
  allRounderRating: number;
}

export interface RankingsResponse {
  format: string;
  updatedAt: string;
  totals: {
    teams: number;
    players: number;
    matches: number;
    completedMatches: number;
    liveMatches: number;
  };
  teams: TeamRankingEntry[];
  batting: PlayerCareerEntry[];
  bowling: PlayerCareerEntry[];
  allRounders: PlayerCareerEntry[];
}

function formatOversFromBalls(legalBalls: number): string {
  const ov = Math.floor(legalBalls / 6);
  const rem = legalBalls % 6;
  return `${ov}.${rem}`;
}

function round(val: number, decimals = 2): number {
  const p = 10 ** decimals;
  return Math.round(val * p) / p;
}

const RANKINGS_CACHE_TTL_MS = 15_000;
const rankingsCache = new Map<string, { data: RankingsResponse; expiresAt: number }>();
const rankingsInFlight = new Map<string, Promise<RankingsResponse>>();

export function invalidateRankingsCache(): void {
  rankingsCache.clear();
}

export async function getRankingsData(formatParam?: string): Promise<RankingsResponse> {
  const normalizedFormat =
    formatParam && ['T20', 'ODI', 'TEST'].includes(formatParam.toUpperCase())
      ? (formatParam.toUpperCase() as MatchFormat)
      : 'ALL';

  const cached = rankingsCache.get(normalizedFormat);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const inflight = rankingsInFlight.get(normalizedFormat);
  if (inflight) {
    return inflight;
  }

  const task = computeRankingsData(normalizedFormat)
    .then((data) => {
      rankingsCache.set(normalizedFormat, { data, expiresAt: Date.now() + RANKINGS_CACHE_TTL_MS });
      return data;
    })
    .finally(() => {
      rankingsInFlight.delete(normalizedFormat);
    });

  rankingsInFlight.set(normalizedFormat, task);
  return task;
}

async function computeRankingsData(formatFilter: MatchFormat | 'ALL'): Promise<RankingsResponse> {
  const matchWhere = formatFilter === 'ALL' ? {} : { format: formatFilter };

  const [teams, players, matches] = await Promise.all([
    prisma.team.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { players: true } } },
    }),
    prisma.player.findMany({
      include: {
        team: { select: { id: true, code: true, name: true, logoUrl: true } },
      },
      orderBy: { name: 'asc' },
    }),
    prisma.match.findMany({
      where: matchWhere,
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        title: true,
        format: true,
        oversPerInnings: true,
        status: true,
        updatedAt: true,
        teamAId: true,
        teamBId: true,
        innings1BattingTeamId: true,
        innings2BattingTeamId: true,
        balls: {
          orderBy: { seq: 'asc' },
          select: {
            innings: true,
            isLegal: true,
            runsOffBat: true,
            extraType: true,
            totalRuns: true,
            isWicket: true,
            wicketType: true,
            strikerId: true,
            nonStrikerId: true,
            bowlerId: true,
            dismissedPlayerId: true,
          },
        },
      },
    }),
  ]);

  // Mutable team accumulators
  interface TeamAcc {
    team: TeamBrief;
    squadCount: number;
    played: number;
    liveCount: number;
    upcomingCount: number;
    wins: number;
    losses: number;
    ties: number;
    runsFor: number;
    nrrOversFor: number;
    legalBallsFor: number;
    runsAgainst: number;
    nrrOversAgainst: number;
    legalBallsAgainst: number;
    totalRunsScored: number;
    totalWicketsTaken: number;
    form: Array<'W' | 'L' | 'T'>;
    results: TeamMatchResult[];
  }

  const teamMap = new Map<number, TeamAcc>();
  for (const t of teams) {
    teamMap.set(t.id, {
      team: { id: t.id, code: t.code, name: t.name, logoUrl: t.logoUrl },
      squadCount: t._count.players,
      played: 0,
      liveCount: 0,
      upcomingCount: 0,
      wins: 0,
      losses: 0,
      ties: 0,
      runsFor: 0,
      nrrOversFor: 0,
      legalBallsFor: 0,
      runsAgainst: 0,
      nrrOversAgainst: 0,
      legalBallsAgainst: 0,
      totalRunsScored: 0,
      totalWicketsTaken: 0,
      form: [],
      results: [],
    });
  }

  // Mutable player career accumulators
  interface PlayerAcc {
    playerId: number;
    name: string;
    role: string;
    jerseyNumber: number | null;
    imageUrl: string | null;
    team: TeamBrief;
    matchIds: Set<string>;
    batInningsKeys: Set<string>;
    bowlInningsKeys: Set<string>;
    runs: number;
    ballsFaced: number;
    fours: number;
    sixes: number;
    dismissals: number;
    fifties: number;
    hundreds: number;
    highestScore: number;
    highestNotOut: boolean;
    legalBallsBowled: number;
    runsConceded: number;
    wickets: number;
    bestWickets: number;
    bestRuns: number;
    threeWickets: number;
  }

  const playerMap = new Map<number, PlayerAcc>();
  for (const p of players) {
    playerMap.set(p.id, {
      playerId: p.id,
      name: p.name,
      role: p.role,
      jerseyNumber: p.jerseyNumber,
      imageUrl: p.imageUrl,
      team: p.team,
      matchIds: new Set(),
      batInningsKeys: new Set(),
      bowlInningsKeys: new Set(),
      runs: 0,
      ballsFaced: 0,
      fours: 0,
      sixes: 0,
      dismissals: 0,
      fifties: 0,
      hundreds: 0,
      highestScore: 0,
      highestNotOut: false,
      legalBallsBowled: 0,
      runsConceded: 0,
      wickets: 0,
      bestWickets: 0,
      bestRuns: 0,
      threeWickets: 0,
    });
  }

  let completedMatches = 0;
  let liveMatches = 0;

  for (const m of matches) {
    const teamA = teamMap.get(m.teamAId);
    const teamB = teamMap.get(m.teamBId);

    if (m.status === MatchStatus.completed) {
      completedMatches += 1;
    } else if (m.status === MatchStatus.live || m.status === MatchStatus.innings_break) {
      liveMatches += 1;
      if (teamA) teamA.liveCount += 1;
      if (teamB) teamB.liveCount += 1;
    } else if (m.status === MatchStatus.upcoming) {
      if (teamA) teamA.upcomingCount += 1;
      if (teamB) teamB.upcomingCount += 1;
    }

    const inn1TeamId = m.innings1BattingTeamId ?? m.teamAId;
    const inn2TeamId =
      m.innings2BattingTeamId ?? (inn1TeamId === m.teamAId ? m.teamBId : m.teamAId);

    let inn1Runs = 0;
    let inn1Wkts = 0;
    let inn1Legal = 0;
    let inn2Runs = 0;
    let inn2Wkts = 0;
    let inn2Legal = 0;

    // Per-match innings tallies for HS / 50s / 100s / Best Bowling
    const matchBat = new Map<string, { playerId: number; runs: number; isOut: boolean }>();
    const matchBowl = new Map<string, { playerId: number; wickets: number; runs: number }>();

    for (const ball of m.balls) {
      if (ball.innings === 1) {
        inn1Runs += ball.totalRuns;
        if (ball.isWicket) inn1Wkts += 1;
        if (ball.isLegal) inn1Legal += 1;
      } else if (ball.innings === 2) {
        inn2Runs += ball.totalRuns;
        if (ball.isWicket) inn2Wkts += 1;
        if (ball.isLegal) inn2Legal += 1;
      }

      const striker = playerMap.get(ball.strikerId);
      const nonStriker = playerMap.get(ball.nonStrikerId);
      const bowler = playerMap.get(ball.bowlerId);

      if (striker) {
        striker.matchIds.add(m.id);
        const key = `${m.id}:${ball.innings}:${striker.playerId}`;
        striker.batInningsKeys.add(key);
        striker.runs += ball.runsOffBat;
        if (ball.extraType !== 'wide') striker.ballsFaced += 1;
        if (ball.runsOffBat === 4) striker.fours += 1;
        if (ball.runsOffBat === 6) striker.sixes += 1;

        let mb = matchBat.get(key);
        if (!mb) {
          mb = { playerId: striker.playerId, runs: 0, isOut: false };
          matchBat.set(key, mb);
        }
        mb.runs += ball.runsOffBat;
      }

      if (nonStriker) {
        nonStriker.matchIds.add(m.id);
        nonStriker.batInningsKeys.add(`${m.id}:${ball.innings}:${nonStriker.playerId}`);
      }

      if (ball.isWicket) {
        const outId = ball.dismissedPlayerId ?? ball.strikerId;
        const outPlayer = playerMap.get(outId);
        if (outPlayer) {
          outPlayer.dismissals += 1;
          const outKey = `${m.id}:${ball.innings}:${outId}`;
          let mb = matchBat.get(outKey);
          if (!mb) {
            mb = { playerId: outId, runs: 0, isOut: true };
            matchBat.set(outKey, mb);
          } else {
            mb.isOut = true;
          }
        }
      }

      if (bowler) {
        bowler.matchIds.add(m.id);
        const bKey = `${m.id}:${ball.innings}:${bowler.playerId}`;
        bowler.bowlInningsKeys.add(bKey);
        if (ball.isLegal) bowler.legalBallsBowled += 1;
        // Charge runs off bat + wide/no_ball extras (not byes/leg_byes)
        const conceded =
          ball.extraType === 'bye' || ball.extraType === 'leg_bye' ? 0 : ball.totalRuns;
        bowler.runsConceded += conceded;
        let mbw = matchBowl.get(bKey);
        if (!mbw) {
          mbw = { playerId: bowler.playerId, wickets: 0, runs: 0 };
          matchBowl.set(bKey, mbw);
        }
        mbw.runs += conceded;
        if (ball.isWicket && ball.wicketType !== 'run_out') {
          bowler.wickets += 1;
          mbw.wickets += 1;
        }
      }
    }

    // Apply per-match batting milestones
    for (const mb of matchBat.values()) {
      const p = playerMap.get(mb.playerId);
      if (!p) continue;
      if (mb.runs >= 100) p.hundreds += 1;
      else if (mb.runs >= 50) p.fifties += 1;
      if (mb.runs > p.highestScore || (mb.runs === p.highestScore && !mb.isOut && !p.highestNotOut)) {
        p.highestScore = mb.runs;
        p.highestNotOut = !mb.isOut;
      }
    }

    // Apply per-match bowling milestones
    for (const mbw of matchBowl.values()) {
      const p = playerMap.get(mbw.playerId);
      if (!p) continue;
      if (mbw.wickets >= 3) p.threeWickets += 1;
      if (
        mbw.wickets > p.bestWickets ||
        (mbw.wickets === p.bestWickets && mbw.wickets > 0 && mbw.runs < p.bestRuns)
      ) {
        p.bestWickets = mbw.wickets;
        p.bestRuns = mbw.runs;
      }
    }

    // Track total runs/wickets for every team across all played balls
    const inn1Team = teamMap.get(inn1TeamId);
    const inn2Team = teamMap.get(inn2TeamId);
    if (inn1Team) {
      inn1Team.totalRunsScored += inn1Runs;
      inn1Team.totalWicketsTaken += inn2Wkts;
    }
    if (inn2Team) {
      inn2Team.totalRunsScored += inn2Runs;
      inn2Team.totalWicketsTaken += inn1Wkts;
    }

    // Official Standings (W / L / T / Pts / NRR) computed strictly from completed matches
    if (m.status === MatchStatus.completed && inn1Team && inn2Team && (inn1Legal > 0 || inn2Legal > 0)) {
      inn1Team.played += 1;
      inn2Team.played += 1;

      const inn1OversFloat = inn1Wkts >= 10 ? m.oversPerInnings : Math.max(1 / 6, inn1Legal / 6);
      const inn2OversFloat = inn2Wkts >= 10 ? m.oversPerInnings : Math.max(1 / 6, inn2Legal / 6);

      inn1Team.runsFor += inn1Runs;
      inn1Team.nrrOversFor += inn1OversFloat;
      inn1Team.legalBallsFor += inn1Legal;
      inn1Team.runsAgainst += inn2Runs;
      inn1Team.nrrOversAgainst += inn2OversFloat;
      inn1Team.legalBallsAgainst += inn2Legal;

      inn2Team.runsFor += inn2Runs;
      inn2Team.nrrOversFor += inn2OversFloat;
      inn2Team.legalBallsFor += inn2Legal;
      inn2Team.runsAgainst += inn1Runs;
      inn2Team.nrrOversAgainst += inn1OversFloat;
      inn2Team.legalBallsAgainst += inn1Legal;

      const inn1ScoreStr = `${inn1Runs}/${inn1Wkts} (${formatOversFromBalls(inn1Legal)})`;
      const inn2ScoreStr = `${inn2Runs}/${inn2Wkts} (${formatOversFromBalls(inn2Legal)})`;
      const completedAt = m.updatedAt.toISOString();

      if (inn1Runs > inn2Runs) {
        const margin = inn1Runs - inn2Runs;
        inn1Team.wins += 1;
        inn2Team.losses += 1;
        inn1Team.form.push('W');
        inn2Team.form.push('L');
        inn1Team.results.push({
          matchId: m.id,
          matchTitle: m.title,
          format: m.format,
          outcome: 'W',
          opponent: inn2Team.team,
          teamScore: inn1ScoreStr,
          opponentScore: inn2ScoreStr,
          resultText: `Won by ${margin} run${margin === 1 ? '' : 's'}`,
          completedAt,
        });
        inn2Team.results.push({
          matchId: m.id,
          matchTitle: m.title,
          format: m.format,
          outcome: 'L',
          opponent: inn1Team.team,
          teamScore: inn2ScoreStr,
          opponentScore: inn1ScoreStr,
          resultText: `Lost by ${margin} run${margin === 1 ? '' : 's'}`,
          completedAt,
        });
      } else if (inn2Runs > inn1Runs) {
        const wktsLeft = Math.max(1, 10 - inn2Wkts);
        inn2Team.wins += 1;
        inn1Team.losses += 1;
        inn2Team.form.push('W');
        inn1Team.form.push('L');
        inn2Team.results.push({
          matchId: m.id,
          matchTitle: m.title,
          format: m.format,
          outcome: 'W',
          opponent: inn1Team.team,
          teamScore: inn2ScoreStr,
          opponentScore: inn1ScoreStr,
          resultText: `Won by ${wktsLeft} wicket${wktsLeft === 1 ? '' : 's'}`,
          completedAt,
        });
        inn1Team.results.push({
          matchId: m.id,
          matchTitle: m.title,
          format: m.format,
          outcome: 'L',
          opponent: inn2Team.team,
          teamScore: inn1ScoreStr,
          opponentScore: inn2ScoreStr,
          resultText: `Lost by ${wktsLeft} wicket${wktsLeft === 1 ? '' : 's'}`,
          completedAt,
        });
      } else {
        inn1Team.ties += 1;
        inn2Team.ties += 1;
        inn1Team.form.push('T');
        inn2Team.form.push('T');
        inn1Team.results.push({
          matchId: m.id,
          matchTitle: m.title,
          format: m.format,
          outcome: 'T',
          opponent: inn2Team.team,
          teamScore: inn1ScoreStr,
          opponentScore: inn2ScoreStr,
          resultText: 'Match tied',
          completedAt,
        });
        inn2Team.results.push({
          matchId: m.id,
          matchTitle: m.title,
          format: m.format,
          outcome: 'T',
          opponent: inn1Team.team,
          teamScore: inn2ScoreStr,
          opponentScore: inn1ScoreStr,
          resultText: 'Match tied',
          completedAt,
        });
      }
    }
  }

  // Finalize player career entries
  const playerCareers: PlayerCareerEntry[] = Array.from(playerMap.values()).map((p) => {
    const batInnings = p.batInningsKeys.size;
    const notOuts = Math.max(0, batInnings - p.dismissals);
    const battingAvg = p.dismissals > 0 ? round(p.runs / p.dismissals, 1) : p.runs;
    const strikeRate = p.ballsFaced > 0 ? round((p.runs * 100) / p.ballsFaced, 1) : 0;

    const bowlInnings = p.bowlInningsKeys.size;
    const economy =
      p.legalBallsBowled > 0 ? round((p.runsConceded * 6) / p.legalBallsBowled, 2) : 0;
    const bowlingAvg = p.wickets > 0 ? round(p.runsConceded / p.wickets, 1) : 0;
    const bowlingStrikeRate = p.wickets > 0 ? round(p.legalBallsBowled / p.wickets, 1) : 0;

    // Dynamic ICC-style rating indices grounded in real DB career output
    const battingRating =
      p.runs > 0 || p.ballsFaced > 0
        ? Math.round(
            180 +
              p.runs * 2.1 +
              Math.min(140, strikeRate * 0.65) +
              p.fifties * 32 +
              p.hundreds * 65 +
              p.sixes * 6
          )
        : 0;

    const bowlingRating =
      p.wickets > 0 || p.legalBallsBowled > 0
        ? Math.round(
            160 +
              p.wickets * 52 +
              p.threeWickets * 48 +
              Math.max(0, (10 - economy) * 24) +
              p.legalBallsBowled * 1.2
          )
        : 0;

    const allRounderRating =
      p.runs > 0 && p.wickets > 0
        ? Math.round(Math.sqrt(Math.max(0, battingRating) * Math.max(0, bowlingRating)) * 0.92)
        : Math.round((battingRating + bowlingRating) * 0.42);

    return {
      rank: 0,
      playerId: p.playerId,
      name: p.name,
      role: p.role,
      jerseyNumber: p.jerseyNumber,
      imageUrl: p.imageUrl,
      team: p.team,
      matches: p.matchIds.size,
      battingInnings: batInnings,
      runs: p.runs,
      ballsFaced: p.ballsFaced,
      highestScore: p.highestScore,
      highestNotOut: p.highestNotOut,
      dismissals: p.dismissals,
      notOuts,
      battingAvg,
      strikeRate,
      fours: p.fours,
      sixes: p.sixes,
      fifties: p.fifties,
      hundreds: p.hundreds,
      battingRating,
      bowlingInnings: bowlInnings,
      legalBallsBowled: p.legalBallsBowled,
      oversBowled: formatOversFromBalls(p.legalBallsBowled),
      runsConceded: p.runsConceded,
      wickets: p.wickets,
      bestWickets: p.bestWickets,
      bestRuns: p.bestRuns,
      bestFigures: p.bestWickets > 0 ? `${p.bestWickets}/${p.bestRuns}` : '—',
      economy,
      bowlingAvg,
      bowlingStrikeRate,
      threeWickets: p.threeWickets,
      bowlingRating,
      allRounderRating,
    };
  });

  const batting = [...playerCareers]
    .sort((a, b) => b.battingRating - a.battingRating || b.runs - a.runs || b.strikeRate - a.strikeRate)
    .map((p, i) => ({ ...p, rank: i + 1 }));

  const bowling = [...playerCareers]
    .sort((a, b) => b.bowlingRating - a.bowlingRating || b.wickets - a.wickets || a.economy - b.economy)
    .map((p, i) => ({ ...p, rank: i + 1 }));

  const allRounders = [...playerCareers]
    .sort((a, b) => b.allRounderRating - a.allRounderRating || b.runs + b.wickets * 20 - (a.runs + a.wickets * 20))
    .map((p, i) => ({ ...p, rank: i + 1 }));

  // Build top batter / bowler per team
  const teamBestBatter = new Map<number, TeamLeaderRef>();
  const teamBestBowler = new Map<number, TeamLeaderRef>();

  for (const p of playerCareers) {
    if (p.runs > 0) {
      const existing = teamBestBatter.get(p.team.id);
      if (!existing || p.runs > Number(existing.valueLabel.split(' ')[0])) {
        teamBestBatter.set(p.team.id, {
          playerId: p.playerId,
          name: p.name,
          imageUrl: p.imageUrl,
          valueLabel: `${p.runs} runs (${p.strikeRate} SR)`,
        });
      }
    }
    if (p.wickets > 0) {
      const existing = teamBestBowler.get(p.team.id);
      if (!existing || p.wickets > Number(existing.valueLabel.split(' ')[0])) {
        teamBestBowler.set(p.team.id, {
          playerId: p.playerId,
          name: p.name,
          imageUrl: p.imageUrl,
          valueLabel: `${p.wickets} wkts (${p.economy} econ)`,
        });
      }
    }
  }

  // Finalize team standings ordered by Points -> Rating -> NRR -> Wins
  const rankedTeams: TeamRankingEntry[] = Array.from(teamMap.values())
    .map((acc) => {
      const points = acc.wins * 2 + acc.ties;
      const winPct = acc.played > 0 ? round((acc.wins * 100) / acc.played, 1) : 0;
      const rrFor = acc.nrrOversFor > 0 ? acc.runsFor / acc.nrrOversFor : 0;
      const rrAgainst = acc.nrrOversAgainst > 0 ? acc.runsAgainst / acc.nrrOversAgainst : 0;
      const nrr = acc.played > 0 ? round(rrFor - rrAgainst, 3) : 0;
      // ICC-style dynamic rating shifting immediately after every win/loss
      const rating = Math.max(
        40,
        Math.round(
          100 +
            acc.wins * 14 -
            acc.losses * 8 +
            acc.ties * 3 +
            nrr * 9 +
            acc.totalRunsScored * 0.018 +
            acc.totalWicketsTaken * 0.35
        )
      );

      return {
        rank: 0,
        team: acc.team,
        squadCount: acc.squadCount,
        played: acc.played,
        liveCount: acc.liveCount,
        upcomingCount: acc.upcomingCount,
        wins: acc.wins,
        losses: acc.losses,
        ties: acc.ties,
        winPct,
        points,
        runsFor: acc.runsFor,
        oversFor: formatOversFromBalls(acc.legalBallsFor),
        runsAgainst: acc.runsAgainst,
        oversAgainst: formatOversFromBalls(acc.legalBallsAgainst),
        nrr,
        rating,
        form: acc.form.slice(0, 5),
        results: acc.results.slice(0, 8),
        totalRunsScored: acc.totalRunsScored,
        totalWicketsTaken: acc.totalWicketsTaken,
        bestBatter: teamBestBatter.get(acc.team.id) ?? null,
        bestBowler: teamBestBowler.get(acc.team.id) ?? null,
      };
    })
    .sort(
      (a, b) =>
        b.points - a.points ||
        b.rating - a.rating ||
        b.nrr - a.nrr ||
        b.wins - a.wins ||
        b.totalRunsScored - a.totalRunsScored
    )
    .map((entry, i) => ({ ...entry, rank: i + 1 }));

  return {
    format: formatFilter,
    updatedAt: new Date().toISOString(),
    totals: {
      teams: teams.length,
      players: players.length,
      matches: matches.length,
      completedMatches,
      liveMatches,
    },
    teams: rankedTeams,
    batting,
    bowling,
    allRounders,
  };
}
