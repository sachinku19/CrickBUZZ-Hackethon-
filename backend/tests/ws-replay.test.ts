import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { MatchFormat, MatchStatus } from '@prisma/client';
import WebSocket from 'ws';
import { createApp } from '../src/app.js';
import { disconnectDatabase, prisma } from '../src/config/db.js';
import { getBallsSince, simulateNextBall, type FormattedBall } from '../src/services/match.service.js';
import { createWebSocketHub, type WsHub } from '../src/ws/hub.js';

function listenOnFreePort(server: http.Server): Promise<number> {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr !== 'string') {
        resolve(addr.port);
      }
    });
  });
}

function makeFakeBall(matchId: string, seq: number): FormattedBall {
  return {
    id: seq,
    matchId,
    seq,
    innings: 1,
    over: 1,
    ballInOver: seq,
    isLegal: true,
    runsOffBat: 1,
    extraRuns: 0,
    totalRuns: 1,
    extraType: 'none',
    isWicket: false,
    wicketType: null,
    striker: { id: 1, name: 'Batter A', imageUrl: null },
    nonStriker: { id: 2, name: 'Batter B', imageUrl: null },
    bowler: { id: 10, name: 'Bowler X', imageUrl: null },
    commentary: null,
    createdAt: new Date().toISOString(),
  };
}

function openSocket(url: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
  });
}

function waitForBallSeqs(
  ws: WebSocket,
  expectedCount: number,
  timeoutMs = 5000
): Promise<number[]> {
  return new Promise((resolve, reject) => {
    const seqs: number[] = [];
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for ${expectedCount} balls (got ${JSON.stringify(seqs)})`));
    }, timeoutMs);

    const onMsg = (raw: WebSocket.RawData) => {
      const msg = JSON.parse(raw.toString()) as { type: string; seq?: number };
      if (msg.type === 'ball' && typeof msg.seq === 'number') {
        seqs.push(msg.seq);
        if (seqs.length >= expectedCount) {
          clearTimeout(timer);
          ws.off('message', onMsg);
          resolve(seqs);
        }
      }
    };

    ws.on('message', onMsg);
  });
}

describe('WebSocket Buffering & Deduplication Unit Test (Phase 07)', () => {
  it('buffers mid-replay live balls and deduplicates overlaps into strict ascending order', async () => {
    const server = http.createServer(createApp());
    const matchId = 'buffer-unit';

    const hub = createWebSocketHub(server, {
      loadMissedBalls: async () => {
        await new Promise((r) => setTimeout(r, 80));
        return [makeFakeBall(matchId, 1), makeFakeBall(matchId, 2)];
      },
    });

    const port = await listenOnFreePort(server);
    const ws = await openSocket(`ws://127.0.0.1:${port}/ws?matchId=${matchId}&since=0`);
    const collector = waitForBallSeqs(ws, 3, 3000);

    // Emit seq=2 (overlap with DB replay!) and seq=3 (brand new live ball!) WHILE replay is sleeping
    await new Promise((r) => setTimeout(r, 20));
    hub.broadcast(matchId, { type: 'ball', ...makeFakeBall(matchId, 2) });
    hub.broadcast(matchId, { type: 'ball', ...makeFakeBall(matchId, 3) });

    const received = await collector;
    assert.deepEqual(received, [1, 2, 3]);

    ws.close();
    await hub.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
});

describe('WebSocket MySQL Replay & 50-Client Fan-Out (Phase 07)', () => {
  const runId = Date.now();
  const testMatchId = `ws-test-${runId}`;
  let server: http.Server;
  let wsHub: WsHub;
  let port = 0;

  before(async () => {
    const ind = await prisma.team.findUnique({ where: { code: 'IND' } });
    const aus = await prisma.team.findUnique({ where: { code: 'AUS' } });
    assert.ok(ind && aus, 'Seeded IND and AUS teams must exist');

    await prisma.match.create({
      data: {
        id: testMatchId,
        title: 'WS Replay Test Match',
        format: MatchFormat.T20,
        oversPerInnings: 20,
        status: MatchStatus.live,
        currentInnings: 1,
        lastSeq: 0,
        isDemo: true,
        teamAId: ind.id,
        teamBId: aus.id,
        innings1BattingTeamId: ind.id,
        innings2BattingTeamId: aus.id,
      },
    });

    server = http.createServer(createApp());
    wsHub = createWebSocketHub(server, {
      loadMissedBalls: (matchId, since) => getBallsSince(matchId, since, 500),
    });
    port = await listenOnFreePort(server);
  });

  after(async () => {
    await wsHub.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await prisma.match.deleteMany({ where: { id: testMatchId } });
    await disconnectDatabase();
  });

  it('replays missed balls [3, 4, 5] in order before live ball [6] for since=2', async () => {
    for (let i = 0; i < 5; i += 1) {
      await simulateNextBall(testMatchId, { wsHub });
    }

    const ws = await openSocket(`ws://127.0.0.1:${port}/ws?matchId=${testMatchId}&since=2`);
    const collector = waitForBallSeqs(ws, 4, 5000);

    // Wait briefly for replay [3,4,5], then emit live ball 6
    await new Promise((r) => setTimeout(r, 150));
    await simulateNextBall(testMatchId, { wsHub });

    const received = await collector;
    assert.deepEqual(received, [3, 4, 5, 6]);
    ws.close();
  });

  it('fans out live ball seq=7 to 50 concurrent WS clients in under 1 second', async () => {
    const clientCount = 50;
    const sockets = await Promise.all(
      Array.from({ length: clientCount }, () =>
        openSocket(`ws://127.0.0.1:${port}/ws?matchId=${testMatchId}&since=6`)
      )
    );

    const waiters = sockets.map(
      (ws) =>
        new Promise<number>((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('Client missed ball 7')), 1000);
          ws.on('message', (raw) => {
            const msg = JSON.parse(raw.toString()) as { type: string; seq?: number };
            if (msg.type === 'ball' && msg.seq === 7) {
              clearTimeout(timer);
              resolve(Date.now());
            }
          });
        })
    );

    const start = Date.now();
    await simulateNextBall(testMatchId, { wsHub });
    const arrivalTimes = await Promise.all(waiters);
    const maxLatencyMs = Math.max(...arrivalTimes) - start;

    console.log(`50-client fan-out max latency: ${maxLatencyMs}ms`);
    assert.ok(maxLatencyMs < 1000, `Expected <1000ms fan-out, got ${maxLatencyMs}ms`);

    for (const ws of sockets) {
      ws.close();
    }
  });
});
