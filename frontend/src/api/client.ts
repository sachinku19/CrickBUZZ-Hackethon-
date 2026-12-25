import type {
  AuthResponse,
  BallEvent,
  BlockedChatItem,
  ChatMessageItem,
  CricketNewsItem,
  ExternalFeedResponse,
  LeaderboardEntry,
  MatchDetailsResponse,
  MatchStatus,
  MatchSummary,
  PredictionBucket,
  PredictionItem,
  PublicUser,
  RankingsResponse,
  TeamWithPlayers,
  TossEvent,
} from '../types/match.ts';

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getWebSocketUrl(matchId = 'demo', since = 0): string {
  const configuredWs = (import.meta.env.VITE_WS_BASE_URL ?? '').trim().replace(/\/+$/, '');
  const derivedFromApi = API_BASE
    ? API_BASE.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://')
    : '';
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const base = configuredWs || derivedFromApi || `${protocol}//${window.location.host}`;
  const params = new URLSearchParams({ matchId, since: String(since) });
  return `${base}/ws?${params.toString()}`;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string> | undefined) ?? {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = (await response.json().catch(() => null)) as
    | { error?: { message?: string; code?: string } }
    | T
    | null;

  if (!response.ok) {
    const errBody = data as { error?: { message?: string; code?: string } } | null;
    throw new ApiClientError(
      errBody?.error?.message ?? `Request failed (${response.status})`,
      response.status,
      errBody?.error?.code
    );
  }

  return data as T;
}

export function signup(payload: { email: string; password: string; name: string }): Promise<AuthResponse> {
  return apiRequest<AuthResponse>('/api/auth/signup', { method: 'POST', body: JSON.stringify(payload) });
}

export function login(payload: { email: string; password: string }): Promise<AuthResponse> {
  return apiRequest<AuthResponse>('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) });
}

export function fetchMe(token: string): Promise<{ user: PublicUser }> {
  return apiRequest<{ user: PublicUser }>('/api/auth/me', {}, token);
}

export function fetchMatches(): Promise<{ matches: MatchSummary[] }> {
  return apiRequest<{ matches: MatchSummary[] }>('/api/matches');
}

export function fetchExternalMatches(): Promise<ExternalFeedResponse> {
  return apiRequest<ExternalFeedResponse>('/api/matches/external/live');
}

export function fetchCricketNews(): Promise<{ articles: CricketNewsItem[] }> {
  return apiRequest<{ articles: CricketNewsItem[] }>('/api/matches/news');
}

export function fetchRankings(format?: string): Promise<RankingsResponse> {
  const query = format && format !== 'ALL' ? `?format=${encodeURIComponent(format)}` : '';
  return apiRequest<RankingsResponse>(`/api/rankings${query}`);
}

export function fetchMatchDetails(matchId: string): Promise<MatchDetailsResponse> {
  return apiRequest<MatchDetailsResponse>(`/api/matches/${encodeURIComponent(matchId)}`);
}

export function fetchBallsSince(matchId: string, since = 0, limit = 100): Promise<{ balls: BallEvent[] }> {
  return apiRequest<{ balls: BallEvent[] }>(
    `/api/matches/${encodeURIComponent(matchId)}/balls?since=${since}&limit=${limit}`
  );
}

export function submitPrediction(
  matchId: string,
  payload: { innings: number; over: number; bucket: PredictionBucket },
  token: string
): Promise<{ prediction: PredictionItem }> {
  return apiRequest<{ prediction: PredictionItem }>(
    `/api/matches/${encodeURIComponent(matchId)}/predictions`,
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export function fetchMyPredictions(matchId: string, token: string): Promise<{ predictions: PredictionItem[] }> {
  return apiRequest<{ predictions: PredictionItem[] }>(
    `/api/matches/${encodeURIComponent(matchId)}/predictions/me`,
    {},
    token
  );
}

export function fetchLeaderboard(matchId: string): Promise<{ leaderboard: LeaderboardEntry[] }> {
  return apiRequest<{ leaderboard: LeaderboardEntry[] }>(
    `/api/matches/${encodeURIComponent(matchId)}/leaderboard`
  );
}

export function fetchChat(matchId: string, limit = 60): Promise<{ messages: ChatMessageItem[] }> {
  return apiRequest<{ messages: ChatMessageItem[] }>(
    `/api/matches/${encodeURIComponent(matchId)}/chat?limit=${limit}`
  );
}

export function sendChat(
  matchId: string,
  text: string,
  token: string
): Promise<{ message: ChatMessageItem }> {
  return apiRequest<{ message: ChatMessageItem }>(
    `/api/matches/${encodeURIComponent(matchId)}/chat`,
    { method: 'POST', body: JSON.stringify({ text }) },
    token
  );
}

export function askMatch(matchId: string, question: string): Promise<{ answer: string }> {
  return apiRequest<{ answer: string }>(
    `/api/matches/${encodeURIComponent(matchId)}/ask`,
    { method: 'POST', body: JSON.stringify({ question }) }
  );
}

export function simulateBall(matchId: string, token: string, count = 1): Promise<unknown> {
  return apiRequest<unknown>(
    `/api/matches/${encodeURIComponent(matchId)}/simulate`,
    { method: 'POST', body: JSON.stringify({ count }) },
    token
  );
}

export function fetchAdminTeams(token: string): Promise<{ teams: TeamWithPlayers[] }> {
  return apiRequest<{ teams: TeamWithPlayers[] }>('/api/admin/teams', {}, token);
}

export function updateMatchStatus(
  matchId: string,
  status: MatchStatus,
  token: string
): Promise<unknown> {
  return apiRequest<unknown>(
    `/api/admin/matches/${encodeURIComponent(matchId)}/status`,
    { method: 'PATCH', body: JSON.stringify({ status }) },
    token
  );
}

export function conductMatchToss(
  matchId: string,
  payload: { winnerTeamId?: number; decision?: 'bat' | 'bowl'; startLive?: boolean },
  token: string
): Promise<{ match: { id: string; status: MatchStatus }; toss: TossEvent }> {
  return apiRequest<{ match: { id: string; status: MatchStatus }; toss: TossEvent }>(
    `/api/admin/matches/${encodeURIComponent(matchId)}/toss`,
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export function fetchBlockedModeration(token: string, matchId?: string): Promise<{ messages: BlockedChatItem[] }> {
  const query = matchId ? `?matchId=${encodeURIComponent(matchId)}` : '';
  return apiRequest<{ messages: BlockedChatItem[] }>(`/api/admin/moderation/blocked${query}`, {}, token);
}

async function uploadImage(path: string, file: File, token: string): Promise<unknown> {
  const form = new FormData();
  form.append('image', file);
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  const data = (await res.json().catch(() => null)) as { error?: { message?: string; code?: string } } | null;
  if (!res.ok) {
    throw new ApiClientError(data?.error?.message ?? `Upload failed (${res.status})`, res.status, data?.error?.code);
  }
  return data;
}

export function uploadPlayerImageFile(playerId: number, file: File, token: string): Promise<unknown> {
  return uploadImage(`/api/admin/players/${playerId}/image`, file, token);
}

export function uploadTeamLogoFile(teamId: number, file: File, token: string): Promise<unknown> {
  return uploadImage(`/api/admin/teams/${teamId}/logo`, file, token);
}
