import type http from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import type { FormattedBall } from '../services/match.service.js';
import { logger } from '../utils/logger.js';
import { createInMemoryPubSub, type WsPubSubAdapter } from './pubsub.js';

export type MissedBallsLoader = (matchId: string, since: number) => Promise<FormattedBall[]>;

interface BufferedFrame {
  seq: number | null;
  encoded: string;
}

export interface TrackedSocket extends WebSocket {
  isAlive: boolean;
  matchId: string;
  lastSentSeq: number;
  isReplaying: boolean;
  pendingBuffer: BufferedFrame[];
  lastReactionAt: number;
}

const ALLOWED_REACTION_EMOJIS = new Set(['🔥', '👏', '🎉', '😱', '6️⃣', '4️⃣', '💔']);
const REACTION_COOLDOWN_MS = 250;

export interface WsHubOptions {
  loadMissedBalls?: MissedBallsLoader;
  pubSub?: WsPubSubAdapter;
}

export interface WsHub {
  wss: WebSocketServer;
  broadcast: (matchId: string, payload: Record<string, unknown>) => number;
  stats: () => { totalClients: number; byMatch: Record<string, number> };
  close: () => Promise<void>;
}

/**
 * Native WebSocket hub mounted at /ws?matchId=<id>&since=<seq>.
 *
 * Replay guarantee (M3):
 * 1. Socket enters buffering mode immediately on connect.
 * 2. Missed balls (seq > since) are loaded in ascending order and sent first.
 * 3. Any live broadcasts arriving mid-replay are buffered, deduplicated against
 *    lastSentSeq, and flushed strictly after replay before switching to live mode.
 *
 * Fan-out performance:
 * JSON is serialized once per broadcast and reused across every socket in the room.
 */
export function createWebSocketHub(server: http.Server, options: WsHubOptions = {}): WsHub {
  const wss = new WebSocketServer({ server, path: '/ws' });
  const rooms = new Map<string, Set<TrackedSocket>>();
  const loadMissedBalls = options.loadMissedBalls;
  const pubSub = options.pubSub ?? createInMemoryPubSub();
  const useExternalPubSub = Boolean(options.pubSub);

  function addToRoom(matchId: string, ws: TrackedSocket): void {
    let room = rooms.get(matchId);
    if (!room) {
      room = new Set<TrackedSocket>();
      rooms.set(matchId, room);
    }
    room.add(ws);
  }

  function removeFromRoom(matchId: string, ws: TrackedSocket): void {
    const room = rooms.get(matchId);
    if (!room) return;
    room.delete(ws);
    if (room.size === 0) {
      rooms.delete(matchId);
    }
  }

  function extractSeq(payload: Record<string, unknown>): number | null {
    if (payload.type === 'ball' && typeof payload.seq === 'number' && Number.isFinite(payload.seq)) {
      return payload.seq;
    }
    return null;
  }

  function sendLiveFrame(ws: TrackedSocket, frame: BufferedFrame): boolean {
    if (ws.readyState !== WebSocket.OPEN) return false;
    if (frame.seq !== null && frame.seq <= ws.lastSentSeq) {
      return false;
    }
    ws.send(frame.encoded);
    if (frame.seq !== null) {
      ws.lastSentSeq = frame.seq;
    }
    return true;
  }

  function fanOutLocal(matchId: string, payload: Record<string, unknown>): number {
    const isAllLobby = matchId === 'all';
    const room = rooms.get(matchId);
    const allRoom = !isAllLobby && payload.type === 'ball' ? rooms.get('all') : undefined;

    if ((!room || room.size === 0) && (!allRoom || allRoom.size === 0)) return 0;

    // Pre-serialize once per event for low-CPU fan-out.
    const frame: BufferedFrame = {
      seq: extractSeq(payload),
      encoded: JSON.stringify(payload),
    };

    let deliveredOrBuffered = 0;

    if (room) {
      for (const client of room) {
        if (client.readyState !== WebSocket.OPEN) continue;

        if (client.isReplaying) {
          client.pendingBuffer.push(frame);
          deliveredOrBuffered += 1;
          continue;
        }

        if (sendLiveFrame(client, frame)) {
          deliveredOrBuffered += 1;
        }
      }
    }

    // Lobby sockets (?matchId=all) receive live ball updates for every match without
    // per-match replay seq deduplication collisions across different matches.
    if (allRoom) {
      for (const client of allRoom) {
        if (client.readyState !== WebSocket.OPEN) continue;
        client.send(frame.encoded);
        deliveredOrBuffered += 1;
      }
    }

    return deliveredOrBuffered;
  }

  pubSub.subscribe((matchId, payload) => {
    fanOutLocal(matchId, payload);
  });

  function broadcast(matchId: string, payload: Record<string, unknown>): number {
    if (useExternalPubSub) {
      void pubSub.publish(matchId, payload).catch((err: unknown) => {
        logger.warn('ws_pubsub_publish_failed', {
          matchId,
          error: err instanceof Error ? err.message : String(err),
        });
      });
      return rooms.get(matchId)?.size ?? 0;
    }

    return fanOutLocal(matchId, payload);
  }

  async function runReplay(ws: TrackedSocket, matchId: string, since: number): Promise<void> {
    if (loadMissedBalls) {
      try {
        const missed = await loadMissedBalls(matchId, since);
        // Guarantee strict ascending seq order even if a custom loader wasn't sorted.
        missed.sort((a, b) => a.seq - b.seq);

        for (const ball of missed) {
          if (ws.readyState !== WebSocket.OPEN) return;
          if (ball.seq <= ws.lastSentSeq) continue;

          ws.send(JSON.stringify({ type: 'ball', ...ball }));
          ws.lastSentSeq = ball.seq;
        }
      } catch (err) {
        logger.warn('ws_replay_failed', {
          matchId,
          since,
          error: err instanceof Error ? err.message : String(err),
        });
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: 'replay_error',
              matchId,
              since,
              message: 'Failed to replay missed balls',
            })
          );
        }
      }
    }

    // Drain anything buffered while replay was running, deduplicating overlaps.
    while (ws.pendingBuffer.length > 0 && ws.readyState === WebSocket.OPEN) {
      const queued = ws.pendingBuffer.splice(0, ws.pendingBuffer.length);
      for (const frame of queued) {
        sendLiveFrame(ws, frame);
      }
    }

    ws.isReplaying = false;
  }

  const heartbeat = setInterval(() => {
    for (const client of wss.clients) {
      const tracked = client as TrackedSocket;
      if (!tracked.isAlive) {
        tracked.terminate();
        continue;
      }
      tracked.isAlive = false;
      tracked.ping();
    }
  }, 30000);

  wss.on('connection', (rawSocket, req) => {
    const ws = rawSocket as TrackedSocket;
    const url = new URL(req.url ?? '/ws', 'http://localhost');
    const matchId = (url.searchParams.get('matchId') ?? 'demo').trim() || 'demo';
    const rawSince = Number.parseInt(url.searchParams.get('since') ?? '0', 10);
    const since = Number.isFinite(rawSince) && rawSince >= 0 ? rawSince : 0;

    const shouldReplay = Boolean(loadMissedBalls) && matchId !== 'all';

    ws.isAlive = true;
    ws.matchId = matchId;
    ws.lastSentSeq = since;
    ws.isReplaying = shouldReplay;
    ws.pendingBuffer = [];
    ws.lastReactionAt = 0;

    addToRoom(matchId, ws);

    logger.info('ws_connected', { matchId, since, roomSize: rooms.get(matchId)?.size ?? 0 });

    ws.send(
      JSON.stringify({
        type: 'connected',
        matchId,
        since,
        serverTime: new Date().toISOString(),
      })
    );

    if (shouldReplay) {
      void runReplay(ws, matchId, since);
    }

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', (rawData) => {
      if (matchId === 'all') return;
      const now = Date.now();
      if (now - ws.lastReactionAt < REACTION_COOLDOWN_MS) return;
      try {
        const parsed = JSON.parse(String(rawData)) as { type?: unknown; emoji?: unknown };
        if (parsed.type !== 'reaction' || typeof parsed.emoji !== 'string') return;
        if (!ALLOWED_REACTION_EMOJIS.has(parsed.emoji)) return;
        ws.lastReactionAt = now;
        broadcast(matchId, {
          type: 'reaction',
          matchId,
          emoji: parsed.emoji,
          id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
          ts: now,
        });
      } catch {
        // Ignore malformed client frames
      }
    });

    ws.on('close', () => {
      removeFromRoom(matchId, ws);
      ws.pendingBuffer = [];
      logger.info('ws_disconnected', { matchId, roomSize: rooms.get(matchId)?.size ?? 0 });
    });

    ws.on('error', (err) => {
      logger.warn('ws_error', { matchId, error: err.message });
    });
  });

  function stats() {
    let totalClients = 0;
    const byMatch: Record<string, number> = {};
    for (const [matchId, room] of rooms.entries()) {
      byMatch[matchId] = room.size;
      totalClients += room.size;
    }
    return { totalClients, byMatch };
  }

  async function close(): Promise<void> {
    clearInterval(heartbeat);
    for (const client of wss.clients) {
      client.terminate();
    }
    await new Promise<void>((resolve) => {
      wss.close(() => resolve());
    });
    await pubSub.close();
  }

  return { wss, broadcast, stats, close };
}
