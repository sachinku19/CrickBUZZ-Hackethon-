import type { Ball } from '@prisma/client';
import { prisma } from '../config/db.js';
import {
  computeInningsSummary,
  computeMatchResultText,
  type EngineBall,
} from './cricket-engine.service.js';

export interface NewsTeamRef {
  id: number;
  code: string;
  name: string;
  logoUrl: string | null;
}

export interface NewsPlayerRef {
  id: number;
  name: string;
  role: string;
  jerseyNumber: number | null;
  imageUrl: string | null;
}

export interface CricketNewsItem {
  id: string;
  category: 'MATCH REPORT' | 'PLAYER SPOTLIGHT' | 'TEAM BRIEF';
  subjectType: 'team' | 'player';
  team: NewsTeamRef;
  player: NewsPlayerRef | null;
  headline: string;
  summary: string;
  body: string[];
  highlights: string[];
  readTime: string;
  publishedAt: string;
  matchId: string | null;
}

const NEWS_BALL_SELECT = {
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

type SelectedNewsBall = Pick<Ball, keyof typeof NEWS_BALL_SELECT>;

function toEngineBall(ball: SelectedNewsBall): EngineBall {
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

function formatRoleLabel(role: string): string {
  return role.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

const NEWS_CACHE_TTL_MS = 4_000;
let newsCache: { data: CricketNewsItem[]; expiresAt: number } | null = null;
let inFlightNews: Promise<CricketNewsItem[]> | null = null;

export function invalidateNewsCache(): void {
  newsCache = null;
}

export async function getCricketNews(): Promise<CricketNewsItem[]> {
  const now = Date.now();
  if (newsCache && newsCache.expiresAt > now) {
    return newsCache.data;
  }
  if (inFlightNews) {
    return inFlightNews;
  }

  inFlightNews = computeCricketNews()
    .then((data) => {
      newsCache = { data, expiresAt: Date.now() + NEWS_CACHE_TTL_MS };
      return data;
    })
    .finally(() => {
      inFlightNews = null;
    });

  return inFlightNews;
}

async function computeCricketNews(): Promise<CricketNewsItem[]> {
  const [matches, teams] = await Promise.all([
    prisma.match.findMany({
      orderBy: [{ isDemo: 'desc' }, { updatedAt: 'desc' }],
      include: {
        teamA: { select: { id: true, code: true, name: true, logoUrl: true } },
        teamB: { select: { id: true, code: true, name: true, logoUrl: true } },
        balls: { orderBy: { seq: 'asc' }, select: NEWS_BALL_SELECT },
      },
    }),
    prisma.team.findMany({
      orderBy: { id: 'asc' },
      include: {
        players: {
          orderBy: { id: 'asc' },
          select: {
            id: true,
            name: true,
            role: true,
            jerseyNumber: true,
            imageUrl: true,
            teamId: true,
          },
        },
      },
    }),
  ]);

  const playerMap = new Map<
    number,
    NewsPlayerRef & { team: NewsTeamRef }
  >();
  const playerByName = new Map<
    string,
    NewsPlayerRef & { team: NewsTeamRef }
  >();
  const teamByCode = new Map<string, NewsTeamRef & { squadCount: number }>();

  for (const t of teams) {
    const teamRef: NewsTeamRef = {
      id: t.id,
      code: t.code,
      name: t.name,
      logoUrl: t.logoUrl,
    };
    teamByCode.set(t.code, { ...teamRef, squadCount: t.players.length });
    for (const p of t.players) {
      const entry = {
        id: p.id,
        name: p.name,
        role: p.role,
        jerseyNumber: p.jerseyNumber,
        imageUrl: p.imageUrl,
        team: teamRef,
      };
      playerMap.set(p.id, entry);
      playerByName.set(p.name, entry);
    }
  }

  const news: CricketNewsItem[] = [];
  const usedPlayers = new Set<number>();
  const now = Date.now();
  let offsetMinutes = 6;

  // 1. Live & completed match stories grounded in real DB scores and performers
  for (const match of matches) {
    const engineBalls = match.balls.map(toEngineBall);
    if (engineBalls.length === 0) continue;

    const inn1 = computeInningsSummary(1, engineBalls, match.oversPerInnings);
    const targetRuns = match.currentInnings === 2 ? inn1.runs + 1 : undefined;
    const inn2 = computeInningsSummary(2, engineBalls, match.oversPerInnings, targetRuns);

    const inn1Team =
      match.innings1BattingTeamId === match.teamB.id ? match.teamB : match.teamA;
    const inn2Team = inn1Team.id === match.teamA.id ? match.teamB : match.teamA;
    const activeSummary = match.currentInnings === 2 ? inn2 : inn1;
    const activeTeam = match.currentInnings === 2 ? inn2Team : inn1Team;
    const bowlingTeam = activeTeam.id === match.teamA.id ? match.teamB : match.teamA;

    const resultText = computeMatchResultText(
      inn1,
      inn2,
      inn1Team.name,
      inn2Team.name,
      match.currentInnings,
      match.oversPerInnings
    );

    const isLive = match.status === 'live' || match.status === 'innings_break';
    const scoreLine = `${activeTeam.name} ${activeSummary.runs}/${activeSummary.wickets} (${activeSummary.overs} ov)`;

    // Team match report
    news.push({
      id: `match-${match.id}`,
      category: 'MATCH REPORT',
      subjectType: 'team',
      team: activeTeam,
      player: null,
      headline: isLive
        ? `${match.title}: ${activeTeam.name} move to ${activeSummary.runs}/${activeSummary.wickets} in ${activeSummary.overs} overs`
        : `${match.title}: ${resultText ?? scoreLine}`,
      summary: isLive
        ? `${activeTeam.name} are scoring at ${activeSummary.runRate.toFixed(2)} runs per over against ${bowlingTeam.name}${resultText ? ` — ${resultText}.` : '.'}`
        : `${inn1Team.name} posted ${inn1.runs}/${inn1.wickets} (${inn1.overs} ov) before ${inn2Team.name} finished on ${inn2.runs}/${inn2.wickets} (${inn2.overs} ov).`,
      body: [
        isLive
          ? `Action is unfolding rapidly in ${match.title} (${match.format}), with ${activeTeam.name} reaching ${activeSummary.runs} for ${activeSummary.wickets} from ${activeSummary.overs} overs at a run rate of ${activeSummary.runRate.toFixed(2)}.`
          : `${match.title} delivered a gripping ${match.format} contest, concluding with ${resultText ?? scoreLine}.`,
        match.currentInnings === 2
          ? `Earlier in the first innings, ${inn1Team.name} compiled ${inn1.runs}/${inn1.wickets} across ${inn1.overs} overs, setting a target of ${inn1.runs + 1} for ${inn2Team.name}.`
          : `${activeTeam.name}'s batters have kept the scoreboard moving steadily while ${bowlingTeam.name}'s bowlers look for timely breakthroughs.`,
        `Follow every ball live in the KrikBuzz Match Centre with over-by-over predictions, full batting and bowling scorecards, and grounded Ask AI insights.`,
      ],
      highlights: [
        `${inn1Team.code}: ${inn1.runs}/${inn1.wickets} (${inn1.overs} ov)`,
        ...(match.currentInnings === 2
          ? [`${inn2Team.code}: ${inn2.runs}/${inn2.wickets} (${inn2.overs} ov)`]
          : [`Current Run Rate: ${activeSummary.runRate.toFixed(2)}`]),
        resultText ?? `Format: ${match.format} (${match.oversPerInnings} overs)`,
      ],
      readTime: '2 min read',
      publishedAt: new Date(now - offsetMinutes * 60_000).toISOString(),
      matchId: match.id,
    });
    offsetMinutes += 14;

    // Top batter spotlight from this match (with player photo)
    const allBatters = [...inn1.batterStats, ...inn2.batterStats].sort(
      (a, b) => b.runs - a.runs || a.balls - b.balls
    );
    const bestBatterStat = allBatters[0];
    if (bestBatterStat && bestBatterStat.runs >= 10) {
      const pInfo = playerMap.get(bestBatterStat.playerId);
      if (pInfo && !usedPlayers.has(pInfo.id)) {
        usedPlayers.add(pInfo.id);
        news.push({
          id: `player-bat-${match.id}-${pInfo.id}`,
          category: 'PLAYER SPOTLIGHT',
          subjectType: 'player',
          team: pInfo.team,
          player: {
            id: pInfo.id,
            name: pInfo.name,
            role: pInfo.role,
            jerseyNumber: pInfo.jerseyNumber,
            imageUrl: pInfo.imageUrl,
          },
          headline: `${pInfo.name} powers ${pInfo.team.name} with ${bestBatterStat.runs} off ${bestBatterStat.balls} balls`,
          summary: `Striking at ${bestBatterStat.strikeRate.toFixed(1)} with ${bestBatterStat.fours} fours and ${bestBatterStat.sixes} sixes in ${match.title}.`,
          body: [
            `${pInfo.name} has been the standout batter for ${pInfo.team.name} in ${match.title}, compiling ${bestBatterStat.runs} runs from ${bestBatterStat.balls} deliveries at a strike rate of ${bestBatterStat.strikeRate.toFixed(1)}.`,
            `With ${bestBatterStat.fours} boundaries and ${bestBatterStat.sixes} maximums, the ${formatRoleLabel(pInfo.role).toLowerCase()} set the tempo and kept pressure firmly back on the bowling attack.`,
            `Supporters can track ${pInfo.name}'s complete ball-by-ball progression and live strike rate inside the Scorecard tab.`,
          ],
          highlights: [
            `Score: ${bestBatterStat.runs}${bestBatterStat.isOut ? '' : '*'} (${bestBatterStat.balls} balls)`,
            `Boundaries: ${bestBatterStat.fours} fours · ${bestBatterStat.sixes} sixes`,
            `Strike Rate: ${bestBatterStat.strikeRate.toFixed(1)}`,
          ],
          readTime: '2 min read',
          publishedAt: new Date(now - offsetMinutes * 60_000).toISOString(),
          matchId: match.id,
        });
        offsetMinutes += 18;
      }
    }

    // Top bowler spotlight from this match (with player photo)
    const allBowlers = [...inn1.bowlerStats, ...inn2.bowlerStats].sort(
      (a, b) => b.wickets - a.wickets || a.economy - b.economy
    );
    const bestBowlerStat = allBowlers[0];
    if (bestBowlerStat && bestBowlerStat.wickets >= 1) {
      const pInfo = playerMap.get(bestBowlerStat.playerId);
      if (pInfo && !usedPlayers.has(pInfo.id)) {
        usedPlayers.add(pInfo.id);
        news.push({
          id: `player-bowl-${match.id}-${pInfo.id}`,
          category: 'PLAYER SPOTLIGHT',
          subjectType: 'player',
          team: pInfo.team,
          player: {
            id: pInfo.id,
            name: pInfo.name,
            role: pInfo.role,
            jerseyNumber: pInfo.jerseyNumber,
            imageUrl: pInfo.imageUrl,
          },
          headline: `${pInfo.name} leads ${pInfo.team.name} attack with ${bestBowlerStat.wickets}/${bestBowlerStat.runsConceded}`,
          summary: `Crucial breakthroughs across ${bestBowlerStat.overs} overs at an economy of ${bestBowlerStat.economy.toFixed(2)} in ${match.title}.`,
          body: [
            `${pInfo.name} delivered a decisive spell for ${pInfo.team.name} in ${match.title}, returning figures of ${bestBowlerStat.wickets} for ${bestBowlerStat.runsConceded} from ${bestBowlerStat.overs} overs.`,
            `Maintaining a tight economy rate of ${bestBowlerStat.economy.toFixed(2)}, ${pInfo.name} broke key partnerships and shifted momentum back to the fielding side.`,
            `Inspect every delivery bowled by ${pInfo.name} in the Live Commentary and Bowling Scorecard sections.`,
          ],
          highlights: [
            `Bowling Figures: ${bestBowlerStat.wickets}/${bestBowlerStat.runsConceded} (${bestBowlerStat.overs} ov)`,
            `Economy Rate: ${bestBowlerStat.economy.toFixed(2)}`,
            `Team: ${pInfo.team.name} (${pInfo.team.code})`,
          ],
          readTime: '2 min read',
          publishedAt: new Date(now - offsetMinutes * 60_000).toISOString(),
          matchId: match.id,
        });
        offsetMinutes += 22;
      }
    }
  }

  // 2. Editorial squad & star dispatches backed by real DB teams and player portraits
  const editorialPlayerBriefs: Array<{
    playerName: string;
    headline: string;
    summary: string;
    body: string[];
    highlights: string[];
    matchId: string | null;
  }> = [
    {
      playerName: 'Virat Kohli',
      headline: 'Virat Kohli sharpens middle-overs tempo ahead of crunch white-ball clash',
      summary: 'India’s senior batter remains the anchor around which the top order builds big totals and clinical chases.',
      body: [
        'Virat Kohli continues to set the benchmark for pacing limited-overs innings, combining low-risk strike rotation with calculated boundary bursts in the middle overs.',
        'Team analysts highlight how Kohli’s running between the wickets relieves pressure on partners while forcing fielding captains to spread protection early.',
        'Keep tabs on Kohli’s crease stats and wagon-wheel tempo live inside the India fixtures on KrikBuzz.',
      ],
      highlights: ['Role: Top-Order Batter', 'Team: India (IND)', 'Specialty: Chase Pacing & Strike Rotation'],
      matchId: 'demo',
    },
    {
      playerName: 'Jasprit Bumrah',
      headline: 'Jasprit Bumrah’s death-over yorkers anchor India’s bowling blueprint',
      summary: 'From new-ball swing to pinpoint yorkers in the slog overs, Bumrah leads the pace unit across phases.',
      body: [
        'Jasprit Bumrah remains India’s most versatile bowling weapon, trusted equally for early powerplay breakthroughs and high-pressure final overs.',
        'His subtle pace variations and sharp seam angle give captains defensive control even on true, batter-friendly surfaces.',
        'Track Bumrah’s spell economy and wicket impact live in KrikBuzz Match Centre.',
      ],
      highlights: ['Role: Fast Bowler', 'Team: India (IND)', 'Specialty: Powerplay & Death Overs'],
      matchId: 'demo',
    },
    {
      playerName: 'Pat Cummins',
      headline: 'Pat Cummins backs Australia’s aggressive bowling combinations for high-scoring venues',
      summary: 'Skipper Cummins emphasizes fearless lengths and depth in the seam rotation for tight T20 contests.',
      body: [
        'Australia captain Pat Cummins has reiterated confidence in a balanced pace attack capable of hitting hard lengths through the middle overs.',
        'Alongside Mitchell Starc, Josh Hazlewood, and leg-spinner Adam Zampa, Australia aim to squeeze scoring rates before batters settle.',
        'Explore the full Australian squad and live bowling figures inside the Squads and Scorecard tabs.',
      ],
      highlights: ['Role: Pace Bowler & Captain', 'Team: Australia (AUS)', 'Key Asset: Hard-Length Hit the Deck'],
      matchId: 'demo',
    },
    {
      playerName: 'Babar Azam',
      headline: 'Babar Azam’s calm top-order craft sets the tone for Pakistan’s ODI chases',
      summary: 'Classical strokeplay and partnership building remain central to Pakistan’s white-ball batting identity.',
      body: [
        'Babar Azam’s ability to pierce cover and control the chase tempo gives Pakistan stability at the top of the order.',
        'With aggressive stroke-makers around him, Babar’s composure ensures required rates stay within reach deep into an innings.',
        'View Pakistan’s complete roster and match scorecards directly from the KrikBuzz hub.',
      ],
      highlights: ['Role: Top-Order Batter', 'Team: Pakistan (PAK)', 'Specialty: Classical Strokeplay & Chases'],
      matchId: 'nz-pak-odi',
    },
  ];

  for (const brief of editorialPlayerBriefs) {
    const pInfo = playerByName.get(brief.playerName);
    if (!pInfo || usedPlayers.has(pInfo.id)) continue;
    usedPlayers.add(pInfo.id);
    news.push({
      id: `spotlight-${pInfo.id}`,
      category: 'PLAYER SPOTLIGHT',
      subjectType: 'player',
      team: pInfo.team,
      player: {
        id: pInfo.id,
        name: pInfo.name,
        role: pInfo.role,
        jerseyNumber: pInfo.jerseyNumber,
        imageUrl: pInfo.imageUrl,
      },
      headline: brief.headline,
      summary: brief.summary,
      body: brief.body,
      highlights: brief.highlights,
      readTime: '3 min read',
      publishedAt: new Date(now - offsetMinutes * 60_000).toISOString(),
      matchId: brief.matchId,
    });
    offsetMinutes += 25;
  }

  const editorialTeamBriefs: Array<{
    code: string;
    headline: string;
    summary: string;
    body: string[];
    highlights: string[];
    matchId: string | null;
  }> = [
    {
      code: 'IND',
      headline: 'India bank on all-round balance and spin depth for T20 dominance',
      summary: 'With Hardik Pandya, Ravindra Jadeja, Axar Patel, and Kuldeep Yadav, India combine batting depth with wicket-taking options.',
      body: [
        'India’s white-ball selection continues to prioritize flexibility through the middle order, allowing aggressive batting right down to number eight.',
        'Their three-pronged spin options complement a formidable pace core, giving the side adaptability across dry and true pitches alike.',
        'Open the India squads or live demo match to inspect every player’s role and real-time match numbers.',
      ],
      highlights: ['All-Round Depth: Pandya, Jadeja & Axar', 'Attacking Spin: Kuldeep Yadav', 'Full 11-player squad active'],
      matchId: 'demo',
    },
    {
      code: 'ENG',
      headline: 'England’s fearless white-ball batting blueprint eyes relentless powerplay starts',
      summary: 'Jos Buttler, Phil Salt, Will Jacks, and Harry Brook headline a batting order built to attack from ball one.',
      body: [
        'England’s white-ball philosophy remains rooted in high-tempo scoring from the opening over, backed by express pace from Jofra Archer and Mark Wood.',
        'With multiple multi-skill all-rounders in the XI, England have the firepower to chase down daunting totals on any ground.',
        'Check England’s fixtures and complete squad list right inside KrikBuzz.',
      ],
      highlights: ['Explosive Top Order: Buttler & Salt', 'Express Pace: Archer & Wood', 'Flexible All-Round Core'],
      matchId: 'ind-eng-t20',
    },
    {
      code: 'SA',
      headline: 'South Africa’s middle-order firepower and pace battery gear up for big series',
      summary: 'Heinrich Klaasen, David Miller, and Kagiso Rabada lead a balanced Proteas squad across formats.',
      body: [
        'South Africa combine explosive boundary-hitting in the middle and death overs with a lethal fast-bowling unit spearheaded by Kagiso Rabada and Anrich Nortje.',
        'Left-arm wrist-spin and finger-spin options round out a squad capable of defending tight totals under pressure.',
        'Browse South Africa’s full squad roster and match results in the Match Centre.',
      ],
      highlights: ['Power Finishers: Klaasen & Miller', 'Pace Spearheads: Rabada & Nortje', 'Spin Control: Maharaj & Shamsi'],
      matchId: 'eng-sa-t20',
    },
    {
      code: 'NZ',
      headline: 'New Zealand lean on tactical discipline and versatile all-rounders',
      summary: 'Kane Williamson, Rachin Ravindra, Daryl Mitchell, and Trent Boult bring poise to every phase of the game.',
      body: [
        'New Zealand’s trademark consistency stems from smart tactical matchups, crisp fielding, and all-rounders who bridge both innings seamlessly.',
        'With swing bowling upfront from Trent Boult and Matt Henry alongside Mitchell Santner’s accuracy, the Black Caps remain tough to break down.',
        'Open the New Zealand vs Pakistan scorecard or NZ squad view for detailed player stats.',
      ],
      highlights: ['Anchor & Flair: Williamson & Ravindra', 'New-Ball Swing: Boult & Henry', 'Spin Control: Mitchell Santner'],
      matchId: 'nz-pak-odi',
    },
  ];

  for (const tb of editorialTeamBriefs) {
    const teamRef = teamByCode.get(tb.code);
    if (!teamRef) continue;
    news.push({
      id: `team-brief-${tb.code.toLowerCase()}`,
      category: 'TEAM BRIEF',
      subjectType: 'team',
      team: {
        id: teamRef.id,
        code: teamRef.code,
        name: teamRef.name,
        logoUrl: teamRef.logoUrl,
      },
      player: null,
      headline: tb.headline,
      summary: tb.summary,
      body: tb.body,
      highlights: tb.highlights,
      readTime: '2 min read',
      publishedAt: new Date(now - offsetMinutes * 60_000).toISOString(),
      matchId: tb.matchId,
    });
    offsetMinutes += 30;
  }

  return news;
}
