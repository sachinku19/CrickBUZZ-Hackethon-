export type UserRole = 'fan' | 'admin';
export type PredictionBucket = '0-5' | '6-10' | '11+';
export type MatchStatus = 'upcoming' | 'live' | 'innings_break' | 'completed';

export interface PublicUser {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  avatarUrl: string | null;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: PublicUser;
}

export interface TeamInfo {
  id: number;
  code: string;
  name: string;
  logoUrl: string | null;
}

export interface PlayerInfo {
  id: number;
  name: string;
  role: string;
  jerseyNumber: number | null;
  imageUrl: string | null;
}

export interface TeamWithPlayers extends TeamInfo {
  players: PlayerInfo[];
}

export interface BatterStat {
  playerId: number;
  name: string;
  imageUrl: string | null;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
  dismissalText?: string | null;
}

export interface BowlerStat {
  playerId: number;
  name: string;
  imageUrl: string | null;
  legalBalls: number;
  overs: string;
  runsConceded: number;
  wickets: number;
  economy: number;
}

export interface InningsDetail {
  innings: number;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  completedOvers: number;
  currentOverNumber: number;
  runRate: number;
  isComplete: boolean;
  batterStats: BatterStat[];
  bowlerStats: BowlerStat[];
}

export interface MatchSummary {
  id: string;
  title: string;
  format: string;
  oversPerInnings: number;
  status: MatchStatus;
  currentInnings: number;
  lastSeq: number;
  isDemo: boolean;
  teamA: TeamInfo;
  teamB: TeamInfo;
  scoreboard: {
    runs: number;
    wickets: number;
    overs: string;
    runRate: number;
    battingTeam: TeamInfo | null;
    bowlingTeam: TeamInfo | null;
    target?: number | null;
    resultText?: string | null;
    innings1?: {
      teamId: number;
      runs: number;
      wickets: number;
      overs: string;
      legalBalls: number;
    };
    innings2?: {
      teamId: number;
      runs: number;
      wickets: number;
      overs: string;
      legalBalls: number;
    };
  };
}

export interface MatchDetailsResponse {
  match: {
    id: string;
    title: string;
    format: string;
    oversPerInnings: number;
    status: MatchStatus;
    currentInnings: number;
    lastSeq: number;
    isDemo: boolean;
    teamA: TeamWithPlayers;
    teamB: TeamWithPlayers;
    innings1Summary: string | null;
    innings2Summary: string | null;
  };
  scoreboard: {
    matchId: string;
    status: MatchStatus;
    currentInnings: number;
    lastSeq: number;
    runs: number;
    wickets: number;
    legalBalls: number;
    overs: string;
    runRate: number;
    battingTeam: TeamInfo | null;
    bowlingTeam: TeamInfo | null;
    target?: number | null;
    resultText?: string | null;
    innings1: InningsDetail;
    innings2: InningsDetail;
  };
  recentBalls: BallEvent[];
}

export interface BallEvent {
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
  extraType: 'none' | 'wide' | 'no_ball' | 'bye' | 'leg_bye';
  isWicket: boolean;
  wicketType: string | null;
  striker: { id: number; name: string; imageUrl: string | null };
  nonStriker: { id: number; name: string; imageUrl: string | null };
  bowler: { id: number; name: string; imageUrl: string | null };
  commentary: string | null;
  createdAt: string;
  scoreboard?: {
    runs: number;
    wickets: number;
    legalBalls?: number;
    overs: string;
    runRate: number;
    currentInnings: number;
    status: MatchStatus;
    lastSeq?: number;
    target?: number | null;
    resultText?: string | null;
    battingTeam?: TeamInfo | null;
    bowlingTeam?: TeamInfo | null;
    inn1TeamId?: number;
    inn2TeamId?: number;
    innings1?: InningsDetail;
    innings2?: InningsDetail;
  };
}

export interface PredictionItem {
  id: number;
  userId: number;
  matchId: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
  actualRuns: number | null;
  pointsAwarded: number | null;
  scoredAt: string | null;
  createdAt: string;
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

export interface ChatMessageItem {
  id: number;
  matchId: string;
  user: { id: number; name: string; avatarUrl: string | null };
  text: string;
  createdAt: string;
}

export interface BlockedChatItem {
  id: number;
  matchId: string;
  user: { id: number; name: string; email: string };
  text: string;
  reason: string | null;
  createdAt: string;
}

export interface TossEvent {
  matchId: string;
  teamA: TeamInfo;
  teamB: TeamInfo;
  winner: TeamInfo;
  decision: 'bat' | 'bowl';
  battingFirst: TeamInfo;
  bowlingFirst: TeamInfo;
  startLive: boolean;
  timestamp: string;
}

export type WsFrame =
  | ({ type: 'ball'; looped?: boolean } & BallEvent)
  | { type: 'commentary'; matchId: string; seq: number; commentary: string }
  | ({ type: 'chat' } & ChatMessageItem)
  | { type: 'over_scored'; matchId: string; innings: number; over: number; actualRuns: number; bucket: PredictionBucket; scoredCount: number }
  | { type: 'innings_summary'; matchId: string; innings: number; summary: string }
  | { type: 'reaction'; matchId: string; emoji: string; id: string; ts: number }
  | { type: 'match_reset'; matchId: string; status: MatchStatus }
  | { type: 'match_status'; matchId: string; status: MatchStatus }
  | ({ type: 'toss' } & TossEvent)
  | { type: 'connected'; matchId: string; since: number; serverTime: string }
  | { type: 'replay_error'; matchId: string; since: number; message: string };

export interface ExternalCricketMatch {
  id: string;
  name: string;
  matchType: string;
  status: string;
  venue: string;
  date: string;
  teams: string[];
  score: Array<{ r: number; w: number; o: number; inning: string }>;
}

export interface ExternalFeedResponse {
  configured: boolean;
  provider: 'cricketdata.org';
  cached: boolean;
  matches: ExternalCricketMatch[];
  message?: string;
}

export interface CricketNewsItem {
  id: string;
  category: 'MATCH REPORT' | 'PLAYER SPOTLIGHT' | 'TEAM BRIEF';
  subjectType: 'team' | 'player';
  team: {
    id: number;
    code: string;
    name: string;
    logoUrl: string | null;
  };
  player: {
    id: number;
    name: string;
    role: string;
    jerseyNumber: number | null;
    imageUrl: string | null;
  } | null;
  headline: string;
  summary: string;
  body: string[];
  highlights: string[];
  readTime: string;
  publishedAt: string;
  matchId: string | null;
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
  opponent: TeamInfo;
  teamScore: string;
  opponentScore: string;
  resultText: string;
  completedAt: string;
}

export interface TeamRankingEntry {
  rank: number;
  team: TeamInfo;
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
  team: TeamInfo;
  matches: number;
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
