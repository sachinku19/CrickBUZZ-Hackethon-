import { useEffect, useState } from 'react';
import { fetchBallsSince } from '../api/client.ts';
import type { BallEvent } from '../types/match.ts';

const matchBallsCache = new Map<string, BallEvent[]>();

function mergeBallsBySeq(base: BallEvent[], incoming: BallEvent[]): BallEvent[] {
  if (incoming.length === 0) return base;
  const bySeq = new Map<number, BallEvent>();
  for (const b of base) bySeq.set(b.seq, b);
  for (const b of incoming) bySeq.set(b.seq, b);
  const sorted = Array.from(bySeq.values()).sort((a, b) => a.seq - b.seq);
  // If a demo match looped back to Innings 1 / an earlier over with higher seq, keep only the latest run.
  let startIdx = 0;
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1]!;
    const curr = sorted[i]!;
    if (curr.innings < prev.innings || (curr.innings === prev.innings && curr.over < prev.over)) {
      startIdx = i;
    }
  }
  return startIdx > 0 ? sorted.slice(startIdx) : sorted;
}

/**
 * Loads complete ball-by-ball history for a match (cached across tab switches)
 * and continuously merges incoming live WebSocket deliveries by `seq`.
 */
export function useMatchBalls(
  matchId: string,
  lastSeq: number,
  recentBalls: BallEvent[]
): { balls: BallEvent[]; loading: boolean } {
  const [balls, setBalls] = useState<BallEvent[]>(() =>
    mergeBallsBySeq(matchBallsCache.get(matchId) ?? [], recentBalls)
  );
  const [loading, setLoading] = useState<boolean>(() => !matchBallsCache.has(matchId));

  useEffect(() => {
    let cancelled = false;
    const cached = matchBallsCache.get(matchId) ?? [];
    setBalls(mergeBallsBySeq(cached, recentBalls));

    async function loadFullHistory() {
      const existing = matchBallsCache.get(matchId) ?? [];
      let since = existing.length > 0 ? existing[existing.length - 1].seq : 0;
      let acc = existing;

      if (since >= lastSeq && acc.length > 0) {
        setLoading(false);
        return;
      }

      if (acc.length === 0) setLoading(true);
      try {
        while (!cancelled) {
          const { balls: batch } = await fetchBallsSince(matchId, since, 500);
          if (cancelled || batch.length === 0) break;
          acc = mergeBallsBySeq(acc, batch);
          since = batch[batch.length - 1].seq;
          if (batch.length < 500) break;
        }
        if (!cancelled) {
          matchBallsCache.set(matchId, acc);
          setBalls((prev) => mergeBallsBySeq(prev, acc));
        }
      } catch {
        // Keep whatever balls are already cached or from recentBalls
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadFullHistory();
    return () => {
      cancelled = true;
    };
    // Re-sync full history when match changes; live updates stream via recentBalls below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId]);

  useEffect(() => {
    if (recentBalls.length === 0) return;
    setBalls((prev) => {
      const merged = mergeBallsBySeq(prev, recentBalls);
      matchBallsCache.set(matchId, merged);
      return merged;
    });
  }, [matchId, recentBalls]);

  return { balls, loading };
}
