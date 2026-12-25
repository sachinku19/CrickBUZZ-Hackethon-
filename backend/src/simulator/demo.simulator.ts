import { MatchStatus } from '@prisma/client';
import { prisma } from '../config/db.js';
import { env } from '../config/env.js';
import { simulateNextBall } from '../services/match.service.js';
import { logger } from '../utils/logger.js';
import type { WsHub } from '../ws/hub.js';

export interface DemoSimulator {
  start: () => void;
  stop: () => void;
}

/**
 * Multi-match live simulator.
 * On every tick (<= 3s), finds every match currently in `live` or `innings_break`
 * status (plus always-live `demo`) and emits one delivery per match.
 * - Switching any match to `live` in Admin starts auto-bowling automatically.
 * - Non-demo matches stop automatically the moment they reach `completed` (target chased / all out / overs done).
 * - The `demo` match loops forever with strictly increasing `seq`.
 */
export function createDemoSimulator(wsHub: WsHub): DemoSimulator {
  let timer: ReturnType<typeof setInterval> | null = null;
  let stopped = false;
  const inFlightMatches = new Set<string>();

  async function emitForMatch(matchId: string): Promise<void> {
    if (inFlightMatches.has(matchId) || stopped) return;
    inFlightMatches.add(matchId);

    try {
      const { ball, scoreboard, looped } = await simulateNextBall(matchId, { wsHub });
      logger.debug('live_ball_emitted', {
        matchId,
        seq: ball.seq,
        innings: ball.innings,
        score: `${scoreboard.runs}/${scoreboard.wickets}`,
        overs: scoreboard.overs,
        status: scoreboard.status,
        looped,
      });
    } catch (err) {
      logger.warn('live_simulator_tick_failed', {
        matchId,
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      inFlightMatches.delete(matchId);
    }
  }

  async function tick(): Promise<void> {
    if (stopped) return;

    try {
      // Only auto-bowl matches explicitly in `live` status.
      // Setting any match (including demo) to `innings_break`, `upcoming`, or `completed` pauses it immediately.
      const liveMatches = await prisma.match.findMany({
        where: {
          status: MatchStatus.live,
        },
        select: { id: true },
      });

      await Promise.all(liveMatches.map((m) => emitForMatch(m.id)));
    } catch (err) {
      logger.warn('live_simulator_query_failed', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  function start(): void {
    if (timer) return;
    stopped = false;
    logger.info('live_simulator_started', {
      demoMatchId: env.DEMO_MATCH_ID,
      intervalMs: env.SIMULATOR_INTERVAL_MS,
    });
    timer = setInterval(() => {
      void tick();
    }, env.SIMULATOR_INTERVAL_MS);
  }

  function stop(): void {
    stopped = true;
    if (timer) {
      clearInterval(timer);
      timer = null;
      logger.info('live_simulator_stopped');
    }
  }

  return { start, stop };
}
