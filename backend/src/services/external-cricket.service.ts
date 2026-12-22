import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

export interface ExternalMatchScore {
  r: number;
  w: number;
  o: number;
  inning: string;
}

export interface ExternalCricketMatch {
  id: string;
  name: string;
  matchType: string;
  status: string;
  venue: string;
  date: string;
  teams: string[];
  score: ExternalMatchScore[];
}

export interface ExternalFeedResponse {
  configured: boolean;
  provider: 'cricketdata.org';
  cached: boolean;
  matches: ExternalCricketMatch[];
  message?: string;
}

const CACHE_TTL_MS = 60_000; // Protect free-tier daily quota (100 req/day on cricketdata.org).
let cache: { fetchedAt: number; matches: ExternalCricketMatch[] } | null = null;

export async function fetchExternalLiveMatches(): Promise<ExternalFeedResponse> {
  if (!env.CRICKET_DATA_API_KEY) {
    return {
      configured: false,
      provider: 'cricketdata.org',
      cached: false,
      matches: [],
      message:
        'Add a free CRICKET_DATA_API_KEY from https://cricketdata.org/ in backend/.env to display real-world live fixtures.',
    };
  }

  if (cache && Date.now() - cache.fetchedAt < CACHE_TTL_MS) {
    return {
      configured: true,
      provider: 'cricketdata.org',
      cached: true,
      matches: cache.matches,
    };
  }

  try {
    const url = `https://api.cricapi.com/v1/currentMatches?apikey=${encodeURIComponent(
      env.CRICKET_DATA_API_KEY
    )}&offset=0`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(6000),
    });

    if (!res.ok) {
      logger.warn('external_cricket_api_error', { status: res.status });
      return {
        configured: true,
        provider: 'cricketdata.org',
        cached: false,
        matches: [],
        message: `External cricket API returned HTTP ${res.status}`,
      };
    }

    const body = (await res.json()) as {
      status?: string;
      data?: Array<{
        id?: string;
        name?: string;
        matchType?: string;
        status?: string;
        venue?: string;
        date?: string;
        teams?: string[];
        score?: ExternalMatchScore[];
      }>;
    };

    const matches: ExternalCricketMatch[] = (body.data ?? []).slice(0, 12).map((m) => ({
      id: m.id ?? '',
      name: m.name ?? 'Cricket Match',
      matchType: (m.matchType ?? 't20').toUpperCase(),
      status: m.status ?? 'Scheduled',
      venue: m.venue ?? 'Venue TBD',
      date: m.date ?? '',
      teams: Array.isArray(m.teams) ? m.teams : [],
      score: Array.isArray(m.score) ? m.score : [],
    }));

    cache = { fetchedAt: Date.now(), matches };

    return {
      configured: true,
      provider: 'cricketdata.org',
      cached: false,
      matches,
    };
  } catch (err) {
    logger.warn('external_cricket_api_failed', {
      error: err instanceof Error ? err.message : String(err),
    });
    return {
      configured: true,
      provider: 'cricketdata.org',
      cached: false,
      matches: [],
      message: 'Could not reach CricketData API right now.',
    };
  }
}
