import http from 'node:http';
import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase, prisma } from './config/db.js';
import { createApp } from './app.js';
import { getBallsSince } from './services/match.service.js';
import { ensureBaseData } from './services/seed-data.service.js';
import { createDemoSimulator } from './simulator/demo.simulator.js';
import { createWebSocketHub } from './ws/hub.js';
import { createRedisPubSub, type WsPubSubAdapter } from './ws/pubsub.js';
import { logger } from './utils/logger.js';

async function bootstrap(): Promise<void> {
  let dbConnected = false;
  try {
    await connectDatabase();
    dbConnected = true;
  } catch (err) {
    logger.warn('MySQL connection not ready at startup; /api/health/ready will report degraded', {
      error: err instanceof Error ? err.message : String(err),
    });
  }

  let pubSub: WsPubSubAdapter | undefined;
  if (env.REDIS_URL) {
    try {
      pubSub = await createRedisPubSub(env.REDIS_URL);
    } catch (err) {
      logger.warn('Redis unavailable; falling back to single-instance WS fan-out', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const app = createApp();
  const server = http.createServer(app);
  const wsHub = createWebSocketHub(server, {
    loadMissedBalls: (matchId, since) => getBallsSince(matchId, since, 500),
    pubSub,
  });
  const simulator = createDemoSimulator(wsHub);

  app.locals.wsHub = wsHub;

  server.listen(env.PORT, () => {
    logger.info('server_started', {
      env: env.NODE_ENV,
      port: env.PORT,
      apiUrl: `http://localhost:${env.PORT}/api`,
      wsUrl: `ws://localhost:${env.PORT}/ws`,
      cloudinaryConfigured: env.cloudinaryEnabled,
    });

    if (dbConnected && !env.isTest) {
      void ensureBaseData(prisma)
        .then((summary) => {
          logger.info('base_data_synced', { ...summary });
        })
        .catch((err: unknown) => {
          logger.warn('base_data_sync_failed', {
            error: err instanceof Error ? err.message : String(err),
          });
        })
        .finally(() => {
          simulator.start();
        });
    }
  });

  let shuttingDown = false;
  async function shutdown(signal: string): Promise<void> {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info('shutdown_initiated', { signal });

    const forceTimer = setTimeout(() => {
      logger.error('shutdown_forced_timeout');
      process.exit(1);
    }, 10000);
    forceTimer.unref();

    try {
      simulator.stop();
      await wsHub.close();
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
      await disconnectDatabase();
      logger.info('shutdown_complete');
      process.exit(0);
    } catch (err) {
      logger.error('shutdown_error', {
        error: err instanceof Error ? err.message : String(err),
      });
      process.exit(1);
    }
  }

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

void bootstrap();
