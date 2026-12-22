import { createClient } from 'redis';
import { logger } from '../utils/logger.js';

export type PubSubHandler = (matchId: string, payload: Record<string, unknown>) => void;

export interface WsPubSubAdapter {
  publish: (matchId: string, payload: Record<string, unknown>) => Promise<void>;
  subscribe: (handler: PubSubHandler) => void;
  close: () => Promise<void>;
}

const CHANNEL = 'krikbuzz:ws:events';

/**
 * Single-instance in-memory adapter (zero external dependency required).
 */
export function createInMemoryPubSub(): WsPubSubAdapter {
  const handlers = new Set<PubSubHandler>();

  return {
    async publish(matchId, payload) {
      for (const handler of handlers) {
        handler(matchId, payload);
      }
    },
    subscribe(handler) {
      handlers.add(handler);
    },
    async close() {
      handlers.clear();
    },
  };
}

/**
 * G1: Multi-instance Redis Pub/Sub adapter so multiple API/WS containers
 * fan out every live match event to every connected fan regardless of instance.
 */
export async function createRedisPubSub(redisUrl: string): Promise<WsPubSubAdapter> {
  const pubClient = createClient({ url: redisUrl });
  const subClient = pubClient.duplicate();
  const handlers = new Set<PubSubHandler>();

  pubClient.on('error', (err) => logger.warn('redis_pub_error', { error: err.message }));
  subClient.on('error', (err) => logger.warn('redis_sub_error', { error: err.message }));

  await Promise.all([pubClient.connect(), subClient.connect()]);

  await subClient.subscribe(CHANNEL, (raw) => {
    try {
      const parsed = JSON.parse(raw) as { matchId?: string; payload?: Record<string, unknown> };
      if (typeof parsed.matchId === 'string' && parsed.payload) {
        for (const handler of handlers) {
          handler(parsed.matchId, parsed.payload);
        }
      }
    } catch (err) {
      logger.warn('redis_message_parse_failed', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  logger.info('redis_pubsub_connected', { channel: CHANNEL });

  return {
    async publish(matchId, payload) {
      await pubClient.publish(CHANNEL, JSON.stringify({ matchId, payload }));
    },
    subscribe(handler) {
      handlers.add(handler);
    },
    async close() {
      handlers.clear();
      await Promise.all([subClient.quit(), pubClient.quit()]);
    },
  };
}
