import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Activity,
  ArrowLeft,
  ClipboardList,
  Info,
  LayoutGrid,
  ListOrdered,
  LogIn,
  LogOut,
  MessageSquare,
  Moon,
  Newspaper,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Target,
  TrendingUp,
  Trophy,
  Users,
} from 'lucide-react';
import {
  fetchChat,
  fetchCricketNews,
  fetchExternalMatches,
  fetchLeaderboard,
  fetchMatchDetails,
  fetchMatches,
  fetchMyPredictions,
  fetchRankings,
} from './api/client.ts';
import { AdminPanel } from './components/AdminPanel.tsx';
import { AskMatchPanel } from './components/AskMatchPanel.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { Avatar } from './components/Avatar.tsx';
import { BallFeed } from './components/BallFeed.tsx';
import { ChaseGraph } from './components/ChaseGraph.tsx';
import { ChatPanel } from './components/ChatPanel.tsx';
import { CricketLoader } from './components/CricketLoader.tsx';
import { FloatingReactionsLayer, type FloatingReaction } from './components/LiveReactions.tsx';
import { MatchHeroWinCard } from './components/MatchHeroWinCard.tsx';
import { MatchInfoPanel } from './components/MatchInfoPanel.tsx';
import { MatchesPage, type FormatFilter, type StatusFilter } from './components/MatchesPage.tsx';
import { MatchNewsFeed } from './components/MatchNewsFeed.tsx';
import { NewsArticlePage } from './components/NewsArticlePage.tsx';
import { OversPanel } from './components/OversPanel.tsx';
import { PlayerDrawer } from './components/PlayerDrawer.tsx';
import { PredictionsPanel } from './components/PredictionsPanel.tsx';
import { RankingsPage } from './components/RankingsPage.tsx';
import { Scorecard } from './components/Scorecard.tsx';
import { Scoreboard, type ScoreboardCelebration } from './components/Scoreboard.tsx';
import { ShareCardModal } from './components/ShareCardModal.tsx';
import { SquadsPanel } from './components/SquadsPanel.tsx';
import { TossOverlay } from './components/TossOverlay.tsx';
import { useAppleSmoothScroll } from './hooks/useAppleSmoothScroll.ts';
import { useAuth } from './hooks/useAuth.ts';
import { useMatchSocket } from './hooks/useMatchSocket.ts';
import { useTheme } from './hooks/useTheme.ts';
import { useVoiceCommentary } from './hooks/useVoiceCommentary.ts';
import type {
  BallEvent,
  ChatMessageItem,
  CricketNewsItem,
  ExternalFeedResponse,
  LeaderboardEntry,
  MatchDetailsResponse,
  MatchSummary,
  PredictionItem,
  RankingsResponse,
  TossEvent,
  WsFrame,
} from './types/match.ts';
import styles from './App.module.css';

type TabKey = 'commentary' | 'info' | 'scorecard' | 'overs' | 'squads' | 'graph' | 'predict' | 'chat' | 'ask' | 'admin';

function readMatchIdFromUrl(): string | null {
  const params = new URLSearchParams(window.location.search);
  const value = params.get('match')?.trim();
  return value || null;
}

function readNewsIdFromUrl(): string | null {
  const params = new URLSearchParams(window.location.search);
  const value = params.get('news')?.trim();
  return value || null;
}

function readRankingsFromUrl(): boolean {
  const params = new URLSearchParams(window.location.search);
  return params.get('view') === 'rankings';
}

const MATCHES_CACHE_KEY = 'krikbuzz_cache_matches_v1';
const NEWS_CACHE_KEY = 'krikbuzz_cache_news_v1';
const EXTERNAL_CACHE_KEY = 'krikbuzz_cache_ext_v1';
const RANKINGS_CACHE_KEY = 'krikbuzz_cache_rankings_v1';

function readJsonCache<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJsonCache(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota issues
  }
}

function getOfflineCacheKey(matchId: string): string {
  return `krikbuzz_offline_match_${matchId}`;
}

function getTossCacheKey(matchId: string): string {
  return `krikbuzz_toss_${matchId}`;
}

function readTossCache(matchId: string): TossEvent | null {
  try {
    const raw = localStorage.getItem(getTossCacheKey(matchId));
    return raw ? (JSON.parse(raw) as TossEvent) : null;
  } catch {
    return null;
  }
}

function readOfflineCache(matchId: string): MatchDetailsResponse | null {
  try {
    const raw = localStorage.getItem(getOfflineCacheKey(matchId));
    return raw ? (JSON.parse(raw) as MatchDetailsResponse) : null;
  } catch {
    return null;
  }
}

export default function App() {
  const { token, user, login, signup, logout } = useAuth();
  const { resolvedTheme, setPreference } = useTheme();
  const {
    enabled: voiceEnabled,
    supported: voiceSupported,
    toggle: toggleVoice,
    announceBall,
  } = useVoiceCommentary();
  const [floatingReactions, setFloatingReactions] = useState<FloatingReaction[]>([]);
  const [activePlayerId, setActivePlayerId] = useState<number | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [activeToss, setActiveToss] = useState<TossEvent | null>(null);
  const [lastToss, setLastToss] = useState<TossEvent | null>(null);
  const lastTossTimestampRef = useRef<string | null>(null);
  useAppleSmoothScroll();
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(() => readMatchIdFromUrl());
  const [selectedNewsId, setSelectedNewsId] = useState<string | null>(() => readNewsIdFromUrl());
  const [showRankings, setShowRankings] = useState<boolean>(() => readRankingsFromUrl());
  const [activeTab, setActiveTab] = useState<TabKey>('commentary');
  const [showAuthModal, setShowAuthModal] = useState(false);

  const [rankingsFormat, setRankingsFormat] = useState<'ALL' | 'T20' | 'ODI'>('ALL');
  const [rankings, setRankings] = useState<RankingsResponse | null>(
    () => readJsonCache<RankingsResponse>(RANKINGS_CACHE_KEY)
  );
  const [rankingsLoading, setRankingsLoading] = useState(false);
  const [rankingsError, setRankingsError] = useState<string | null>(null);

  // Matches Hub & News State — hydrate synchronously from cache for instant Cricbuzz-style paint
  const [matches, setMatches] = useState<MatchSummary[]>(
    () => readJsonCache<MatchSummary[]>(MATCHES_CACHE_KEY) ?? []
  );
  const matchesRef = useRef<MatchSummary[]>(matches);
  useEffect(() => {
    matchesRef.current = matches;
  }, [matches]);
  const [externalFeed, setExternalFeed] = useState<ExternalFeedResponse | null>(
    () => readJsonCache<ExternalFeedResponse>(EXTERNAL_CACHE_KEY)
  );
  const [matchesLoading, setMatchesLoading] = useState(
    () => (readJsonCache<MatchSummary[]>(MATCHES_CACHE_KEY) ?? []).length === 0
  );
  const [matchesError, setMatchesError] = useState<string | null>(null);
  const [newsArticles, setNewsArticles] = useState<CricketNewsItem[]>(
    () => readJsonCache<CricketNewsItem[]>(NEWS_CACHE_KEY) ?? []
  );
  const [newsLoading, setNewsLoading] = useState(
    () => (readJsonCache<CricketNewsItem[]>(NEWS_CACHE_KEY) ?? []).length === 0
  );
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [formatFilter, setFormatFilter] = useState<FormatFilter>('ALL');

  // Subscribe to the "all" lobby room on the Matches Hub so EVERY live card ticks ball-by-ball;
  // switch to the specific match room for isolated updates & exact replay when inside a match.
  const activeMatchId = selectedMatchId ?? 'all';
  const [details, setDetails] = useState<MatchDetailsResponse | null>(() =>
    selectedMatchId ? readOfflineCache(selectedMatchId) : null
  );
  const [recentBalls, setRecentBalls] = useState<BallEvent[]>(() =>
    selectedMatchId ? readOfflineCache(selectedMatchId)?.recentBalls ?? [] : []
  );
  const [isOfflineCached, setIsOfflineCached] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wsTarget, setWsTarget] = useState<{ matchId: string; since: number } | null>(() =>
    selectedMatchId ? null : { matchId: 'all', since: 0 }
  );
  const selectedMatchIdRef = useRef<string | null>(selectedMatchId);
  selectedMatchIdRef.current = selectedMatchId;
  const matchRequestSeqRef = useRef(0);

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [myPredictions, setMyPredictions] = useState<PredictionItem[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessageItem[]>([]);
  const [celebration, setCelebration] = useState<ScoreboardCelebration | null>(null);
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [headerHidden, setHeaderHidden] = useState(false);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Live Cricbuzz-style browser tab title synced to the active match/news page
  useEffect(() => {
    if (selectedMatchId && details && details.match.id === selectedMatchId) {
      const { match, scoreboard } = details;
      const hasStarted =
        scoreboard.runs > 0 || scoreboard.wickets > 0 || scoreboard.legalBalls > 0;
      const batCode = (scoreboard.battingTeam ?? match.teamA).code;
      const bowlCode = (scoreboard.bowlingTeam ?? match.teamB).code;

      if (!hasStarted) {
        document.title = `${match.teamA.code} vs ${match.teamB.code} | KrikBuzz`;
        return;
      }

      const overs = scoreboard.overs.endsWith('.0')
        ? scoreboard.overs.slice(0, -2)
        : scoreboard.overs;
      const statusSuffix =
        match.status === 'completed' && scoreboard.resultText
          ? ` — ${scoreboard.resultText}`
          : '';
      document.title = `${batCode} ${scoreboard.runs}/${scoreboard.wickets} (${overs}) vs ${bowlCode}${statusSuffix} | KrikBuzz`;
      return;
    }

    if (!selectedMatchId && showRankings) {
      document.title = 'Team & Player Rankings | KrikBuzz';
      return;
    }

    if (!selectedMatchId && selectedNewsId) {
      const article = newsArticles.find((a) => a.id === selectedNewsId);
      document.title = article ? `${article.headline} | KrikBuzz` : 'Cricket News | KrikBuzz';
      return;
    }

    const liveMatch = matches.find(
      (m) => (m.status === 'live' || m.status === 'innings_break') && m.lastSeq > 0
    );
    if (liveMatch) {
      const batCode = (liveMatch.scoreboard.battingTeam ?? liveMatch.teamA).code;
      const bowlCode = (liveMatch.scoreboard.bowlingTeam ?? liveMatch.teamB).code;
      const overs = liveMatch.scoreboard.overs.endsWith('.0')
        ? liveMatch.scoreboard.overs.slice(0, -2)
        : liveMatch.scoreboard.overs;
      document.title = `${batCode} ${liveMatch.scoreboard.runs}/${liveMatch.scoreboard.wickets} (${overs}) vs ${bowlCode} | KrikBuzz`;
      return;
    }

    document.title = 'KrikBuzz';
  }, [details, matches, newsArticles, selectedMatchId, selectedNewsId, showRankings]);

  // Smart headroom scroll: hide brand bar on downward scroll, reveal on slight upward scroll
  useEffect(() => {
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (y <= 32) {
        setHeaderHidden(false);
        lastY = y;
        return;
      }
      const delta = y - lastY;
      if (delta > 8) {
        setHeaderHidden(true);
        lastY = y;
      } else if (delta < -6) {
        setHeaderHidden(false);
        lastY = y;
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Auto-clear the in-box 3D celebration after its 2.6s animation finishes.
  useEffect(() => {
    if (!celebration) return;
    const timer = setTimeout(() => setCelebration(null), 2650);
    return () => clearTimeout(timer);
  }, [celebration]);

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    };
  }, []);

  const navigateToMatch = useCallback((matchId: string | null) => {
    if (matchId === selectedMatchIdRef.current && !selectedNewsId && !showRankings) {
      return;
    }
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = null;
    }
    matchRequestSeqRef.current += 1;
    selectedMatchIdRef.current = matchId;

    const url = new URL(window.location.href);
    url.searchParams.delete('news');
    url.searchParams.delete('view');
    if (matchId) {
      url.searchParams.set('match', matchId);
    } else {
      url.searchParams.delete('match');
    }
    window.history.pushState({}, '', url.toString());
    setSelectedNewsId(null);
    setShowRankings(false);
    setSelectedMatchId(matchId);
    setActiveTab('commentary');
    setActivePlayerId(null);
    setShowShareModal(false);
    setFloatingReactions([]);
    setCelebration(null);
    setError(null);
    setWsTarget(matchId ? null : { matchId: 'all', since: 0 });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [selectedNewsId, showRankings]);

  const navigateToNews = useCallback((articleId: string | null) => {
    const url = new URL(window.location.href);
    url.searchParams.delete('match');
    url.searchParams.delete('view');
    if (articleId) {
      url.searchParams.set('news', articleId);
    } else {
      url.searchParams.delete('news');
    }
    window.history.pushState({}, '', url.toString());
    setSelectedMatchId(null);
    setShowRankings(false);
    setSelectedNewsId(articleId);
    setCelebration(null);
    setError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const navigateToRankings = useCallback(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete('match');
    url.searchParams.delete('news');
    url.searchParams.set('view', 'rankings');
    window.history.pushState({}, '', url.toString());
    selectedMatchIdRef.current = null;
    setSelectedMatchId(null);
    setSelectedNewsId(null);
    setShowRankings(true);
    setCelebration(null);
    setError(null);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const loadRankings = useCallback(async (fmt: 'ALL' | 'T20' | 'ODI' = rankingsFormat) => {
    setRankingsLoading(true);
    setRankingsError(null);
    try {
      const res = await fetchRankings(fmt);
      setRankings(res);
      if (fmt === 'ALL') writeJsonCache(RANKINGS_CACHE_KEY, res);
    } catch (err) {
      setRankingsError(err instanceof Error ? err.message : 'Unable to load rankings.');
    } finally {
      setRankingsLoading(false);
    }
  }, [rankingsFormat]);

  useEffect(() => {
    if (showRankings) {
      void loadRankings(rankingsFormat);
    }
  }, [showRankings, rankingsFormat, loadRankings]);

  useEffect(() => {
    const onPopState = () => {
      setSelectedMatchId(readMatchIdFromUrl());
      setSelectedNewsId(readNewsIdFromUrl());
      setShowRankings(readRankingsFromUrl());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const loadMatchesList = useCallback(async () => {
    setMatchesLoading(true);
    try {
      const res = await fetchMatches();
      // Preserve any live WebSocket match card that is already ahead of the HTTP poll snapshot.
      setMatches((prev) => {
        const next =
          prev.length === 0
            ? res.matches
            : (() => {
              const prevById = new Map(prev.map((m) => [m.id, m]));
              return res.matches.map((incoming) => {
                const existing = prevById.get(incoming.id);
                if (existing && existing.lastSeq > incoming.lastSeq) {
                  return existing;
                }
                return incoming;
              });
            })();
        writeJsonCache(MATCHES_CACHE_KEY, next);
        return next;
      });
      setMatchesError(null);
    } catch (err) {
      setMatchesError(
        err instanceof Error ? err.message : 'Unable to reach server. Please try again.'
      );
    } finally {
      setMatchesLoading(false);
    }
  }, []);

  const loadExternalFeed = useCallback(async () => {
    try {
      const res = await fetchExternalMatches();
      setExternalFeed(res);
      writeJsonCache(EXTERNAL_CACHE_KEY, res);
    } catch {
      // Non-fatal
    }
  }, []);

  const loadCricketNews = useCallback(async () => {
    setNewsLoading(true);
    try {
      const res = await fetchCricketNews();
      setNewsArticles(res.articles);
      writeJsonCache(NEWS_CACHE_KEY, res.articles);
    } catch {
      // Non-fatal
    } finally {
      setNewsLoading(false);
    }
  }, []);

  useEffect(() => {
    let extStarted = false;
    const startExternalFeed = () => {
      if (extStarted) return;
      extStarted = true;
      void loadExternalFeed();
    };

    // Priority 1: Load MySQL matches & news first with zero competition from external API.
    // Priority 2: Load third-party CricketData API silently in the background AFTER SQL finishes.
    void Promise.allSettled([loadMatchesList(), loadCricketNews()]).finally(() => {
      startExternalFeed();
    });
    const extFallbackTimer = setTimeout(startExternalFeed, 3_500);

    // WebSocket handles real-time ball ticks; light background sync keeps statuses & news fresh.
    const matchesTimer = setInterval(() => {
      void loadMatchesList();
    }, 15_000);
    const newsTimer = setInterval(() => {
      void loadCricketNews();
    }, 20_000);

    return () => {
      clearTimeout(extFallbackTimer);
      clearInterval(matchesTimer);
      clearInterval(newsTimer);
    };
  }, [loadCricketNews, loadExternalFeed, loadMatchesList]);

  const refreshMatch = useCallback(async (matchId: string) => {
    const reqId = ++matchRequestSeqRef.current;
    try {
      const data = await fetchMatchDetails(matchId);
      if (selectedMatchIdRef.current !== matchId || reqId !== matchRequestSeqRef.current) {
        return null;
      }
      setDetails(data);
      setRecentBalls(data.recentBalls);
      setIsOfflineCached(false);
      setError(null);
      localStorage.setItem(getOfflineCacheKey(matchId), JSON.stringify(data));
      return data;
    } catch (err) {
      if (selectedMatchIdRef.current !== matchId || reqId !== matchRequestSeqRef.current) {
        return null;
      }
      const cached = readOfflineCache(matchId);
      if (cached) {
        setDetails(cached);
        setRecentBalls(cached.recentBalls);
        setIsOfflineCached(true);
        setError(null);
      } else {
        setDetails(null);
        setRecentBalls([]);
        setError(err instanceof Error ? err.message : 'Unable to load match data');
      }
      return null;
    } finally {
      if (selectedMatchIdRef.current === matchId && reqId === matchRequestSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  const refreshPredictionsAndBoard = useCallback(async (matchId: string) => {
    try {
      const lb = await fetchLeaderboard(matchId);
      if (selectedMatchIdRef.current !== matchId) return;
      setLeaderboard(lb.leaderboard);
    } catch {
      // Non-fatal
    }
    if (token) {
      try {
        const mine = await fetchMyPredictions(matchId, token);
        if (selectedMatchIdRef.current !== matchId) return;
        setMyPredictions(mine.predictions);
      } catch {
        // Non-fatal
      }
    } else if (selectedMatchIdRef.current === matchId) {
      setMyPredictions([]);
    }
  }, [token]);

  const refreshChat = useCallback(async (matchId: string) => {
    try {
      const res = await fetchChat(matchId, 60);
      if (selectedMatchIdRef.current !== matchId) return;
      setChatMessages(res.messages);
    } catch {
      // Non-fatal
    }
  }, []);

  const applyBallToMatchesList = useCallback((frame: Extract<WsFrame, { type: 'ball' }>) => {
    const sb = frame.scoreboard;
    if (!sb) return;
    setMatches((prev) => {
      let changed = false;
      const next = prev.map((m) => {
        if (m.id !== frame.matchId) return m;
        if (frame.seq <= m.lastSeq) return m;
        changed = true;
        const prevInn1 = m.scoreboard.innings1;
        const prevInn2 = m.scoreboard.innings2;
        const inn1TeamId = sb.inn1TeamId ?? prevInn1?.teamId ?? m.teamA.id;
        const inn2TeamId = sb.inn2TeamId ?? prevInn2?.teamId ?? m.teamB.id;

        return {
          ...m,
          status: sb.status,
          currentInnings: sb.currentInnings,
          lastSeq: Math.max(m.lastSeq, frame.seq),
          scoreboard: {
            ...m.scoreboard,
            runs: sb.runs,
            wickets: sb.wickets,
            overs: sb.overs,
            runRate: sb.runRate,
            target: sb.target ?? m.scoreboard.target,
            resultText: sb.resultText ?? m.scoreboard.resultText,
            battingTeam: sb.battingTeam ?? m.scoreboard.battingTeam,
            bowlingTeam: sb.bowlingTeam ?? m.scoreboard.bowlingTeam,
            ...(sb.innings1 && sb.innings2
              ? {
                innings1: {
                  teamId: inn1TeamId,
                  runs: sb.innings1.runs,
                  wickets: sb.innings1.wickets,
                  overs: sb.innings1.overs,
                  legalBalls: sb.innings1.legalBalls,
                },
                innings2: {
                  teamId: inn2TeamId,
                  runs: sb.innings2.runs,
                  wickets: sb.innings2.wickets,
                  overs: sb.innings2.overs,
                  legalBalls: sb.innings2.legalBalls,
                },
              }
              : sb.currentInnings === 1
                ? {
                  innings1: {
                    teamId: inn1TeamId,
                    runs: sb.runs,
                    wickets: sb.wickets,
                    overs: sb.overs,
                    legalBalls: frame.isLegal
                      ? (prevInn1?.legalBalls ?? 0) + 1
                      : prevInn1?.legalBalls ?? 0,
                  },
                }
                : {
                  innings2: {
                    teamId: inn2TeamId,
                    runs: sb.runs,
                    wickets: sb.wickets,
                    overs: sb.overs,
                    legalBalls: frame.isLegal
                      ? (prevInn2?.legalBalls ?? 0) + 1
                      : prevInn2?.legalBalls ?? 0,
                  },
                }),
          },
        };
      });
      if (!changed) return prev;
      writeJsonCache(MATCHES_CACHE_KEY, next);
      return next;
    });
  }, []);

  const handleLobbyFrame = useCallback(
    (frame: WsFrame) => {
      if (frame.type === 'ball') {
        applyBallToMatchesList(frame);
      }
    },
    [applyBallToMatchesList]
  );

  const handleWsFrame = useCallback(
    (frame: WsFrame) => {
      // Keep the All Matches hub cards & top match chips synced live — 1 ball at a time!
      if (frame.type === 'ball' && frame.scoreboard) {
        applyBallToMatchesList(frame);
      }

      if (!selectedMatchId || selectedMatchIdRef.current !== selectedMatchId) return;

      if (frame.type === 'connected') {
        setIsOfflineCached(false);
        return;
      }

      if (frame.type === 'match_reset' && frame.matchId === selectedMatchId) {
        setRecentBalls([]);
        setCelebration(null);
        setLastToss(null);
        lastTossTimestampRef.current = null;
        try {
          localStorage.removeItem(getTossCacheKey(selectedMatchId));
        } catch {
          // Ignore storage error
        }
        void refreshMatch(selectedMatchId);
        void loadMatchesList();
        return;
      }

      if (frame.type === 'match_status') {
        setMatches((prev) =>
          prev.map((m) => (m.id === frame.matchId ? { ...m, status: frame.status } : m))
        );
        if (frame.matchId === selectedMatchId) {
          setDetails((prev) =>
            prev
              ? {
                ...prev,
                match: { ...prev.match, status: frame.status },
                scoreboard: { ...prev.scoreboard, status: frame.status },
              }
              : prev
          );
          if (frame.status === 'live' || frame.status === 'completed') {
            void refreshMatch(selectedMatchId);
          }
        }
        return;
      }

      if (frame.type === 'toss' && frame.matchId === selectedMatchId) {
        // Deduplicate so the admin who triggered the toss never gets a second coin spin
        // when the WebSocket broadcast echoes back right after the HTTP response.
        if (lastTossTimestampRef.current === frame.timestamp) {
          return;
        }
        lastTossTimestampRef.current = frame.timestamp;
        setRecentBalls([]);
        setCelebration(null);
        setActiveToss(frame);
        setLastToss(frame);
        writeJsonCache(getTossCacheKey(selectedMatchId), frame);
        void refreshMatch(selectedMatchId);
        void loadMatchesList();
        return;
      }

      if (frame.type === 'ball') {
        if (frame.matchId !== selectedMatchId) return;
        setIsOfflineCached(false);
        const incomingBall: BallEvent = frame;
        const ballAgeMs = incomingBall.createdAt
          ? Date.now() - Date.parse(incomingBall.createdAt)
          : 0;
        const isLiveDelivery = !Number.isFinite(ballAgeMs) || ballAgeMs < 15_000;

        setRecentBalls((prev) => {
          const latestPrev = prev[0];
          const didRestartLoop =
            Boolean(frame.looped) ||
            (latestPrev !== undefined &&
              (incomingBall.innings < latestPrev.innings ||
                (incomingBall.innings === latestPrev.innings &&
                  incomingBall.over < latestPrev.over)));

          const nextBalls = didRestartLoop
            ? [incomingBall]
            : prev.some((b) => b.seq === incomingBall.seq)
              ? prev
              : [incomingBall, ...prev].slice(0, 30);

          setDetails((prevDetails) => {
            if (!prevDetails || prevDetails.match.id !== selectedMatchId) return prevDetails;
            const sb = frame.scoreboard;
            if (!sb) return prevDetails;
            const next: MatchDetailsResponse = {
              ...prevDetails,
              match: {
                ...prevDetails.match,
                lastSeq: Math.max(prevDetails.match.lastSeq, incomingBall.seq),
                currentInnings: sb.currentInnings,
                status: sb.status,
              },
              scoreboard: {
                ...prevDetails.scoreboard,
                runs: sb.runs,
                wickets: sb.wickets,
                legalBalls: sb.legalBalls ?? prevDetails.scoreboard.legalBalls,
                overs: sb.overs,
                runRate: sb.runRate,
                currentInnings: sb.currentInnings,
                status: sb.status,
                lastSeq: Math.max(prevDetails.scoreboard.lastSeq, sb.lastSeq ?? incomingBall.seq),
                target: sb.target !== undefined ? sb.target : prevDetails.scoreboard.target,
                resultText: sb.resultText !== undefined ? sb.resultText : prevDetails.scoreboard.resultText,
                battingTeam: sb.battingTeam ?? prevDetails.scoreboard.battingTeam,
                bowlingTeam: sb.bowlingTeam ?? prevDetails.scoreboard.bowlingTeam,
                innings1: sb.innings1 ?? prevDetails.scoreboard.innings1,
                innings2: sb.innings2 ?? prevDetails.scoreboard.innings2,
              },
              recentBalls: nextBalls,
            };
            writeJsonCache(getOfflineCacheKey(selectedMatchId), next);
            return next;
          });

          return nextBalls;
        });

        if (isLiveDelivery && (incomingBall.isWicket || (incomingBall.isLegal && incomingBall.ballInOver === 6))) {
          void loadCricketNews();
        }

        // Only fall back to HTTP refresh if an older backend frame lacks full innings1/innings2 stats.
        const hasAtomicStats = Boolean(
          frame.scoreboard?.innings1 && frame.scoreboard?.innings2
        );
        if (!hasAtomicStats) {
          if (refreshTimerRef.current) {
            clearTimeout(refreshTimerRef.current);
          }
          refreshTimerRef.current = setTimeout(() => {
            if (selectedMatchIdRef.current === selectedMatchId) {
              void refreshMatch(selectedMatchId);
            }
          }, 120);
        }

        if (isLiveDelivery) {
          if (incomingBall.isWicket) {
            setCelebration({ kind: 'wicket', ball: incomingBall, key: incomingBall.seq });
          } else if (incomingBall.runsOffBat === 6) {
            setCelebration({ kind: 'six', ball: incomingBall, key: incomingBall.seq });
          } else if (incomingBall.runsOffBat === 4) {
            setCelebration({ kind: 'four', ball: incomingBall, key: incomingBall.seq });
          }

          announceBall(incomingBall);

          if (
            incomingBall.isWicket &&
            notificationsEnabled &&
            'Notification' in window &&
            Notification.permission === 'granted'
          ) {
            new Notification('WICKET! — Krikbuzz Live', {
              body: `${incomingBall.bowler.name} dismissed ${incomingBall.striker.name} (${incomingBall.wicketType ?? 'out'})`,
            });
          }
        }
        return;
      }

      if (frame.type === 'commentary' && frame.matchId === selectedMatchId) {
        setRecentBalls((prev) =>
          prev.map((b) => (b.seq === frame.seq ? { ...b, commentary: frame.commentary } : b))
        );
        return;
      }

      if (frame.type === 'chat' && frame.matchId === selectedMatchId) {
        setChatMessages((prev) => {
          if (prev.some((m) => m.id === frame.id)) return prev;
          return [
            ...prev,
            {
              id: frame.id,
              matchId: frame.matchId,
              user: frame.user,
              text: frame.text,
              createdAt: frame.createdAt,
            },
          ].slice(-80);
        });
        return;
      }

      if (frame.type === 'over_scored' && frame.matchId === selectedMatchId) {
        void refreshPredictionsAndBoard(selectedMatchId);
        return;
      }

      if (frame.type === 'innings_summary' && frame.matchId === selectedMatchId) {
        setDetails((prev) =>
          prev
            ? {
              ...prev,
              match: {
                ...prev.match,
                ...(frame.innings === 1
                  ? { innings1Summary: frame.summary }
                  : { innings2Summary: frame.summary }),
              },
            }
            : prev
        );
        void refreshMatch(selectedMatchId);
        return;
      }

      if (frame.type === 'reaction' && frame.matchId === selectedMatchId) {
        const nextReaction: FloatingReaction = {
          id: frame.id,
          emoji: frame.emoji,
          leftPercent: 18 + Math.random() * 64,
          driftPx: Math.round((Math.random() - 0.5) * 48),
        };
        setFloatingReactions((prev) => [...prev.slice(-18), nextReaction]);
        window.setTimeout(() => {
          setFloatingReactions((prev) => prev.filter((item) => item.id !== nextReaction.id));
        }, 2200);
      }
    },
    [announceBall, notificationsEnabled, refreshMatch, refreshPredictionsAndBoard, selectedMatchId]
  );

  const wsEnabled = wsTarget !== null && wsTarget.matchId === activeMatchId;
  const wsInitialSince = wsEnabled ? wsTarget.since : 0;

  const { status: wsStatus, lastSeq, setBaselineSeq, simulateReconnect, sendReaction } = useMatchSocket(
    activeMatchId,
    handleWsFrame,
    wsInitialSince,
    wsEnabled
  );

  // Keep every other match chip in the top sub-nav bar ticking live ball-by-ball
  // even while the user is viewing a different match (e.g., completed or upcoming).
  useMatchSocket('all', handleLobbyFrame, 0, Boolean(selectedMatchId));

  const handleRetryMatch = useCallback(async () => {
    if (!selectedMatchId) return;
    setLoading(true);
    setError(null);
    const data = await refreshMatch(selectedMatchId);
    if (data && selectedMatchIdRef.current === selectedMatchId) {
      setBaselineSeq(data.match.lastSeq);
      setWsTarget({ matchId: selectedMatchId, since: data.match.lastSeq });
      simulateReconnect();
      void refreshChat(selectedMatchId);
      void refreshPredictionsAndBoard(selectedMatchId);
    }
  }, [
    refreshChat,
    refreshMatch,
    refreshPredictionsAndBoard,
    selectedMatchId,
    setBaselineSeq,
    simulateReconnect,
  ]);

  useEffect(() => {
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = null;
    }

    if (!selectedMatchId) {
      setDetails(null);
      setRecentBalls([]);
      setLoading(false);
      setError(null);
      setWsTarget({ matchId: 'all', since: 0 });
      void loadMatchesList();
      void loadCricketNews();
      return;
    }

    selectedMatchIdRef.current = selectedMatchId;
    setLoading(true);
    setWsTarget(null);
    setLastToss(readTossCache(selectedMatchId));
    const cached = readOfflineCache(selectedMatchId);
    const hubMatch = matchesRef.current.find((m) => m.id === selectedMatchId) ?? null;
    // Never flash an outdated localStorage snapshot while online: only pre-paint it if
    // it is at least as fresh as the live Hub card (otherwise wait for the fresh HTTP fetch).
    const cacheIsFresh =
      cached !== null && hubMatch !== null && cached.match.lastSeq >= hubMatch.lastSeq;
    setDetails(cacheIsFresh ? cached : null);
    setRecentBalls(cacheIsFresh ? cached.recentBalls : []);
    setIsOfflineCached(false);
    setChatMessages([]);
    setLeaderboard([]);
    setMyPredictions([]);

    void refreshMatch(selectedMatchId).then((data) => {
      if (selectedMatchIdRef.current !== selectedMatchId) return;
      if (data) {
        setBaselineSeq(data.match.lastSeq);
        setWsTarget({ matchId: selectedMatchId, since: data.match.lastSeq });
      } else if (cached) {
        setBaselineSeq(cached.match.lastSeq);
        setWsTarget({ matchId: selectedMatchId, since: cached.match.lastSeq });
      }
    });
    void loadCricketNews();
    void refreshChat(selectedMatchId);
    void refreshPredictionsAndBoard(selectedMatchId);
  }, [loadCricketNews, loadMatchesList, refreshChat, refreshMatch, refreshPredictionsAndBoard, selectedMatchId, setBaselineSeq]);

  // Auto-recover immediately whenever the match falls back to OFFLINE CACHE or the
  // WebSocket drops (e.g. Render cold start/restart) so the scoreboard never gets stuck.
  useEffect(() => {
    if (!selectedMatchId) return;
    if (!isOfflineCached && wsStatus === 'open') return;

    const retryTimer = setInterval(() => {
      void refreshMatch(selectedMatchId).then((data) => {
        if (data && selectedMatchIdRef.current === selectedMatchId) {
          setBaselineSeq(data.match.lastSeq);
          setWsTarget({ matchId: selectedMatchId, since: data.match.lastSeq });
        }
      });
    }, 4_000);

    return () => clearInterval(retryTimer);
  }, [isOfflineCached, refreshMatch, selectedMatchId, setBaselineSeq, wsStatus]);

  async function handleToggleNotifications() {
    if (!('Notification' in window)) {
      return;
    }
    if (notificationsEnabled) {
      setNotificationsEnabled(false);
      return;
    }
    const perm =
      Notification.permission === 'granted'
        ? 'granted'
        : await Notification.requestPermission();
    if (perm === 'granted') {
      setNotificationsEnabled(true);
    }
  }

  const tabs: Array<{ key: TabKey; label: string; icon: ReactNode }> = [
    { key: 'commentary', label: 'Live', icon: <Activity size={14} aria-hidden="true" /> },
    { key: 'info', label: 'Info', icon: <Info size={14} aria-hidden="true" /> },
    { key: 'scorecard', label: 'Scorecard', icon: <ClipboardList size={14} aria-hidden="true" /> },
    { key: 'overs', label: 'Overs', icon: <ListOrdered size={14} aria-hidden="true" /> },
    { key: 'squads', label: 'Squads', icon: <Users size={14} aria-hidden="true" /> },
    { key: 'graph', label: 'Chase Graph', icon: <TrendingUp size={14} aria-hidden="true" /> },
    { key: 'predict', label: 'Predict', icon: <Target size={14} aria-hidden="true" /> },
    { key: 'chat', label: 'Fan Chat', icon: <MessageSquare size={14} aria-hidden="true" /> },
    { key: 'ask', label: 'Ask AI', icon: <Sparkles size={14} aria-hidden="true" /> },
    ...(user?.role === 'admin'
      ? [{ key: 'admin' as TabKey, label: 'Admin', icon: <SlidersHorizontal size={14} aria-hidden="true" /> }]
      : []),
  ];

  const activeInn = details
    ? details.match.currentInnings === 2
      ? details.scoreboard.innings2
      : details.scoreboard.innings1
    : null;

  const topBatter = activeInn?.batterStats.length
    ? [...activeInn.batterStats].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0]
    : null;

  const topBowler = activeInn?.bowlerStats.length
    ? [...activeInn.bowlerStats].sort((a, b) => b.wickets - a.wickets || a.economy - b.economy)[0]
    : null;

  const suggestedOver = details
    ? (details.match.currentInnings === 2
      ? details.scoreboard.innings2.completedOvers
      : details.scoreboard.innings1.completedOvers) + 2
    : 1;

  return (
    <div className={styles.page}>
      <div
        className={`${styles.chromeFixed} ${headerHidden && selectedMatchId ? styles.chromeFixedHidden : ''
          }`}
      >
        <header className={styles.headerWrap}>
          <div className={styles.topbar}>
            <div className={styles.brandGroup}>
              <button
                type="button"
                className={styles.brand}
                onClick={() => navigateToMatch(null)}
                aria-label="Go to all matches"
              >
                <img
                  src="/krikbuzz-logo.png"
                  alt="KrikBuzz"
                  className={styles.brandLogo}
                />
                <h1 className="sr-only">KrikBuzz</h1>
              </button>

              {!selectedMatchId ? (
                <div className={styles.navTabsLeft}>
                  <button
                    type="button"
                    className={`${styles.tab} ${!selectedNewsId && !showRankings ? styles.tabActive : ''}`}
                    onClick={() => navigateToMatch(null)}
                    aria-label="All Matches"
                    title="All Matches"
                  >
                    <LayoutGrid size={14} aria-hidden="true" />
                    <span className={styles.navBtnLabel}>All Matches</span>
                  </button>

                  <button
                    type="button"
                    className={`${styles.tab} ${showRankings ? styles.tabActive : ''}`}
                    onClick={navigateToRankings}
                    aria-label="Rankings"
                    title="Rankings"
                  >
                    <Trophy size={14} aria-hidden="true" />
                    <span className={styles.navBtnLabel}>Rankings</span>
                  </button>

                  {selectedNewsId && (
                    <span className={`${styles.tab} ${styles.tabActive} ${styles.hidePhone}`} style={{ cursor: 'default' }}>
                      <Newspaper size={14} aria-hidden="true" />
                      Cricket News
                    </span>
                  )}
                </div>
              ) : (
                <div className={styles.navTabsLeft}>
                  <button
                    type="button"
                    className={styles.backBtn}
                    onClick={() => navigateToMatch(null)}
                    aria-label="Back to Matches"
                    title="Back to Matches"
                  >
                    <ArrowLeft size={14} aria-hidden="true" />
                    <span className={styles.navBtnLabel}>Matches</span>
                  </button>
                  <button
                    type="button"
                    className={styles.tab}
                    onClick={navigateToRankings}
                    aria-label="Rankings"
                    title="Rankings"
                  >
                    <Trophy size={14} aria-hidden="true" />
                    <span className={styles.navBtnLabel}>Rankings</span>
                  </button>
                </div>
              )}
            </div>

            {!selectedMatchId && !selectedNewsId && !showRankings && (
              <div className={styles.navInlineFilters}>
                <div className={styles.pillGroup} role="group" aria-label="Filter by status">
                  {(['all', 'live', 'upcoming', 'completed'] as StatusFilter[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      className={`${styles.filterBtn} ${statusFilter === s ? styles.filterActive : ''}`}
                      onClick={() => setStatusFilter(s)}
                      aria-pressed={statusFilter === s}
                    >
                      {s === 'all' ? 'All' : s.charAt(0).toUpperCase() + s.slice(1)}
                    </button>
                  ))}
                </div>

                <span className={styles.navDivider} aria-hidden="true" />

                <div className={styles.pillGroup} role="group" aria-label="Filter by format">
                  {(['ALL', 'T20', 'ODI', 'TEST'] as FormatFilter[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      className={`${styles.filterBtn} ${formatFilter === f ? styles.filterActive : ''}`}
                      onClick={() => setFormatFilter(f)}
                      aria-pressed={formatFilter === f}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className={styles.authArea}>
              {!selectedMatchId && !selectedNewsId && !showRankings && (
                <button
                  type="button"
                  className={styles.refreshBtn}
                  onClick={() => {
                    void loadMatchesList();
                    void loadExternalFeed();
                    void loadCricketNews();
                  }}
                  disabled={matchesLoading}
                >
                  <RefreshCw size={12} aria-hidden="true" />
                  <span className={styles.refreshLabel}>Refresh</span>
                </button>
              )}

              <button
                type="button"
                className={styles.themeIconBtn}
                onClick={() => setPreference(resolvedTheme === 'dark' ? 'light' : 'dark')}
                aria-label={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                title={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              >
                {resolvedTheme === 'dark' ? (
                  <Sun size={15} aria-hidden="true" />
                ) : (
                  <Moon size={15} aria-hidden="true" />
                )}
              </button>

              {user ? (
                <>
                  <span className={styles.userChip} title={user.email}>
                    <Avatar name={user.name} imageUrl={user.avatarUrl} size={20} tone="secondary" />
                    <span className={styles.userName}>{user.name}</span>
                    <span className={styles.roleTag}>{user.role}</span>
                  </span>
                  <button
                    type="button"
                    className={styles.logoutBtn}
                    onClick={logout}
                    aria-label="Logout"
                    title="Logout"
                  >
                    <LogOut size={13} aria-hidden="true" />
                    <span className={styles.navBtnLabel}>Logout</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className={styles.authBtn}
                  onClick={() => setShowAuthModal(true)}
                  aria-label="Sign In"
                  title="Sign In"
                >
                  <LogIn size={13} aria-hidden="true" />
                  <span className={styles.navBtnLabel}>Sign In</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {selectedMatchId && (
          <div className={styles.subNavWrap}>
            <div className={styles.matchStrip} aria-label="Switch matches">
              {matches.map((m) => {
                const chipLive = m.status === 'live' || m.status === 'innings_break';
                return (
                  <button
                    key={m.id}
                    type="button"
                    className={`${styles.matchChip} ${m.id === selectedMatchId ? styles.matchChipActive : ''}`}
                    onClick={() => navigateToMatch(m.id)}
                  >
                    <Avatar name={m.teamA.code} imageUrl={m.teamA.logoUrl} size={18} tone="tertiary" />
                    <span>{m.teamA.code} vs</span>
                    <Avatar name={m.teamB.code} imageUrl={m.teamB.logoUrl} size={18} tone="primary" />
                    <span>{m.teamB.code}</span>
                    {m.lastSeq > 0 && (
                      <span className={styles.chipScore}>
                        {m.scoreboard.runs}/{m.scoreboard.wickets} ({m.scoreboard.overs} ov)
                      </span>
                    )}
                    {chipLive ? (
                      <span className={styles.chipLiveTag}>
                        <span className={styles.miniLiveDot} aria-hidden="true" />
                        LIVE
                      </span>
                    ) : (
                      <span className={styles.chipStatusTag}>{m.status.toUpperCase()}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
      <div
        className={selectedMatchId ? styles.chromeSpacerMatch : styles.chromeSpacerHome}
        aria-hidden="true"
      />

      <main className={styles.shell}>
        {!selectedMatchId && showRankings ? (
          <RankingsPage
            data={rankings}
            loading={rankingsLoading}
            error={rankingsError}
            format={rankingsFormat}
            onChangeFormat={(fmt) => setRankingsFormat(fmt)}
            onRefresh={() => void loadRankings(rankingsFormat)}
            onOpenMatch={(mId) => navigateToMatch(mId)}
          />
        ) : !selectedMatchId && selectedNewsId ? (
          (() => {
            const activeArticle =
              newsArticles.find((a) => a.id === selectedNewsId) ?? newsArticles[0] ?? null;
            if (!activeArticle) {
              return (
                <div className={styles.stateCard}>
                  {newsLoading ? (
                    <CricketLoader label="Loading cricket article…" />
                  ) : (
                    'Article not found.'
                  )}
                </div>
              );
            }
            return (
              <NewsArticlePage
                article={activeArticle}
                relatedArticles={newsArticles.filter((a) => a.id !== activeArticle.id).slice(0, 6)}
                allArticles={newsArticles}
                onBack={() => navigateToNews(null)}
                onSelectArticle={(id) => navigateToNews(id)}
                onOpenMatch={(mId) => navigateToMatch(mId)}
              />
            );
          })()
        ) : !selectedMatchId ? (
          <MatchesPage
            matches={matches}
            matchesLoading={matchesLoading}
            matchesError={matchesError}
            onRetryMatches={() => {
              void loadMatchesList();
              void loadExternalFeed();
              void loadCricketNews();
            }}
            externalFeed={externalFeed}
            newsArticles={newsArticles}
            newsLoading={newsLoading}
            statusFilter={statusFilter}
            formatFilter={formatFilter}
            onSelectMatch={(id) => navigateToMatch(id)}
            onOpenArticle={(id) => navigateToNews(id)}
          />
        ) : (
          <>
            {loading && !details ? (
              <div className={styles.stateCard}>
                <CricketLoader label="Loading live match data…" />
              </div>
            ) : error && !details ? (
              <div className={styles.stateCard} role="alert">
                <p>{error}</p>
                <button
                  type="button"
                  className={styles.authBtn}
                  onClick={() => void handleRetryMatch()}
                  disabled={loading}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  {loading ? 'Retrying…' : 'Retry'}
                </button>
              </div>
            ) : details ? (
              <>
                <div className={styles.heroRow}>
                  <Scoreboard
                    details={details}
                    recentBalls={recentBalls}
                    wsStatus={wsStatus}
                    lastSeq={Math.max(lastSeq, details.match.lastSeq)}
                    isOfflineCached={isOfflineCached}
                    notificationsEnabled={notificationsEnabled}
                    voiceEnabled={voiceEnabled}
                    voiceSupported={voiceSupported}
                    celebration={celebration}
                    onToggleNotifications={() => void handleToggleNotifications()}
                    onToggleVoice={toggleVoice}
                    onReact={sendReaction}
                    onSelectPlayer={(id) => setActivePlayerId(id)}
                  />

                  <MatchHeroWinCard
                    details={details}
                    recentBalls={recentBalls}
                    topBatter={topBatter ?? null}
                    topBowler={topBowler ?? null}
                    onSelectPlayer={(id) => setActivePlayerId(id)}
                  />
                </div>

                <nav
                  className={`${styles.matchTabsBar} ${headerHidden ? styles.matchTabsBarCompact : ''}`}
                  role="tablist"
                  aria-label="Match sections"
                >
                  {tabs.map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === t.key}
                      className={`${styles.matchTab} ${activeTab === t.key ? styles.matchTabActive : ''}`}
                      onClick={() => setActiveTab(t.key)}
                    >
                      {t.icon}
                      {t.label}
                    </button>
                  ))}
                </nav>

                <div className={styles.grid}>
                  <div
                    className={`${styles.commentaryPane} ${headerHidden ? styles.paneCompact : ''
                      } ${activeTab !== 'commentary' ? styles.hiddenOnMobile : ''
                      }`}
                  >
                    <BallFeed balls={recentBalls} details={details} />
                  </div>

                  <aside
                    key={activeTab}
                    className={`${styles.tabContentPane} ${headerHidden ? styles.paneCompact : ''}`}
                    aria-label={
                      activeTab === 'commentary'
                        ? 'Match highlights sidebar'
                        : `${tabs.find((t) => t.key === activeTab)?.label ?? 'Match'} panel`
                    }
                  >
                    {activeTab === 'commentary' && (
                      <MatchNewsFeed
                        articles={newsArticles}
                        loading={newsLoading}
                        matchId={selectedMatchId}
                        teamCodes={[details.match.teamA.code, details.match.teamB.code]}
                        onOpenArticle={(id) => navigateToNews(id)}
                      />
                    )}

                    {activeTab === 'info' && (
                      <MatchInfoPanel
                        details={details}
                        toss={lastToss?.matchId === selectedMatchId ? lastToss : null}
                        onSelectPlayer={(id) => setActivePlayerId(id)}
                      />
                    )}
                    {activeTab === 'scorecard' && (
                      <Scorecard details={details} recentBalls={recentBalls} />
                    )}
                    {activeTab === 'overs' && (
                      <OversPanel details={details} recentBalls={recentBalls} />
                    )}
                    {activeTab === 'squads' && (
                      <SquadsPanel
                        details={details}
                        onSelectPlayer={(id) => setActivePlayerId(id)}
                      />
                    )}
                    {activeTab === 'graph' && (
                      <ChaseGraph details={details} recentBalls={recentBalls} />
                    )}
                    {activeTab === 'predict' && (
                      <PredictionsPanel
                        matchId={selectedMatchId}
                        currentInnings={details.match.currentInnings}
                        suggestedOver={Math.min(details.match.oversPerInnings, suggestedOver)}
                        maxOvers={details.match.oversPerInnings}
                        token={token}
                        myPredictions={myPredictions}
                        leaderboard={leaderboard}
                        onRequireAuth={() => setShowAuthModal(true)}
                        onSubmitted={() => void refreshPredictionsAndBoard(selectedMatchId)}
                      />
                    )}
                    {activeTab === 'chat' && (
                      <ChatPanel
                        matchId={selectedMatchId}
                        token={token}
                        messages={chatMessages}
                        onRequireAuth={() => setShowAuthModal(true)}
                      />
                    )}
                    {activeTab === 'ask' && <AskMatchPanel matchId={selectedMatchId} />}
                    {activeTab === 'admin' && user?.role === 'admin' && token && (
                      <AdminPanel
                        matchId={selectedMatchId}
                        currentStatus={details.match.status}
                        teamA={details.match.teamA}
                        teamB={details.match.teamB}
                        token={token}
                        onTossConducted={(toss) => {
                          lastTossTimestampRef.current = toss.timestamp;
                          setRecentBalls([]);
                          setCelebration(null);
                          setActiveToss(toss);
                          setLastToss(toss);
                          writeJsonCache(getTossCacheKey(selectedMatchId), toss);
                        }}
                        onChanged={() => {
                          void refreshMatch(selectedMatchId);
                          void loadMatchesList();
                        }}
                      />
                    )}
                  </aside>
                </div>
              </>
            ) : null}
          </>
        )}
      </main>

      <footer className={styles.footer}>
        KrikBuzz · Live Cricket Match Centre
      </footer>

      {showAuthModal && (
        <AuthModal
          onClose={() => setShowAuthModal(false)}
          onLogin={login}
          onSignup={signup}
        />
      )}

      {activeToss && (
        <TossOverlay toss={activeToss} onClose={() => setActiveToss(null)} />
      )}

      <FloatingReactionsLayer reactions={floatingReactions} />

      {activePlayerId !== null && details && (
        <PlayerDrawer
          playerId={activePlayerId}
          details={details}
          recentBalls={recentBalls}
          onClose={() => setActivePlayerId(null)}
        />
      )}

      {showShareModal && details && (
        <ShareCardModal
          details={details}
          onClose={() => setShowShareModal(false)}
        />
      )}
    </div>
  );
}
