import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { MatchFormat, MatchStatus, UserRole } from '@prisma/client';
import { createApp } from '../src/app.js';
import { disconnectDatabase, prisma } from '../src/config/db.js';
import { signAccessToken } from '../src/utils/jwt.js';

const app = createApp();
const runId = Date.now();
const testMatchId = `test-match-${runId}`;
const fanEmail = `match-fan-${runId}@krikbuzz.test`;
const adminEmail = `match-admin-${runId}@krikbuzz.test`;

let fanToken = '';
let adminToken = '';

before(async () => {
  const ind = await prisma.team.findUnique({ where: { code: 'IND' } });
  const aus = await prisma.team.findUnique({ where: { code: 'AUS' } });
  assert.ok(ind && aus, 'Seeded IND and AUS teams must exist');

  await prisma.match.create({
    data: {
      id: testMatchId,
      title: 'Test Match (Isolated)',
      format: MatchFormat.T20,
      oversPerInnings: 1,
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

  const fan = await prisma.user.create({
    data: { email: fanEmail, passwordHash: 'x', name: 'Match Fan', role: UserRole.fan },
  });
  const admin = await prisma.user.create({
    data: { email: adminEmail, passwordHash: 'x', name: 'Match Admin', role: UserRole.admin },
  });

  fanToken = signAccessToken({ sub: fan.id, email: fan.email, role: fan.role });
  adminToken = signAccessToken({ sub: admin.id, email: admin.email, role: admin.role });
});

after(async () => {
  await prisma.match.deleteMany({ where: { id: testMatchId } });
  await prisma.user.deleteMany({ where: { email: { in: [fanEmail, adminEmail] } } });
  await disconnectDatabase();
});

describe('Matches & Simulator API Contract (Phase 05–06)', () => {
  it('GET /api/matches returns list including demo and test match', async () => {
    const res = await request(app).get('/api/matches');
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body.matches));
    assert.ok(res.body.matches.some((m: { id: string }) => m.id === 'demo'));
    assert.ok(res.body.matches.some((m: { id: string }) => m.id === testMatchId));
  });

  it('POST /api/matches/:id/simulate enforces auth (401) and admin role (403)', async () => {
    const unauth = await request(app).post(`/api/matches/${testMatchId}/simulate`).send({});
    assert.equal(unauth.status, 401);

    const forbidden = await request(app)
      .post(`/api/matches/${testMatchId}/simulate`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({});
    assert.equal(forbidden.status, 403);
  });

  it('admin simulates balls with accurate legal overs, wides, wickets, and replay since=<seq>', async () => {
    // 1. Six off bat (legal) -> 6/0 (0.1)
    const b1 = await request(app)
      .post(`/api/matches/${testMatchId}/simulate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ runsOffBat: 6, extraType: 'none', isWicket: false });
    assert.equal(b1.status, 201);
    assert.equal(b1.body.ball.seq, 1);
    assert.equal(b1.body.scoreboard.runs, 6);
    assert.equal(b1.body.scoreboard.overs, '0.1');

    // 2. Wide (illegal) -> 7/0 (still 0.1!)
    const b2 = await request(app)
      .post(`/api/matches/${testMatchId}/simulate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ runsOffBat: 0, extraRuns: 1, extraType: 'wide', isWicket: false });
    assert.equal(b2.status, 201);
    assert.equal(b2.body.ball.seq, 2);
    assert.equal(b2.body.scoreboard.runs, 7);
    assert.equal(b2.body.scoreboard.overs, '0.1');

    // 3. Wicket (legal) -> 7/1 (0.2)
    const b3 = await request(app)
      .post(`/api/matches/${testMatchId}/simulate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ runsOffBat: 0, extraRuns: 0, extraType: 'none', isWicket: true, wicketType: 'bowled' });
    assert.equal(b3.status, 201);
    assert.equal(b3.body.ball.seq, 3);
    assert.equal(b3.body.scoreboard.wickets, 1);
    assert.equal(b3.body.scoreboard.overs, '0.2');

    // 4. GET balls?since=1 -> must return seq 2 and 3 in strict ascending order
    const replay = await request(app).get(`/api/matches/${testMatchId}/balls?since=1`);
    assert.equal(replay.status, 200);
    assert.deepEqual(
      replay.body.balls.map((b: { seq: number }) => b.seq),
      [2, 3]
    );
  });

  it('concurrent simulate requests produce strictly unique sequential seq values', async () => {
    const responses = await Promise.all([
      request(app)
        .post(`/api/matches/${testMatchId}/simulate`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ runsOffBat: 1, extraType: 'none', isWicket: false }),
      request(app)
        .post(`/api/matches/${testMatchId}/simulate`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ runsOffBat: 1, extraType: 'none', isWicket: false }),
      request(app)
        .post(`/api/matches/${testMatchId}/simulate`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ runsOffBat: 1, extraType: 'none', isWicket: false }),
    ]);

    for (const r of responses) {
      assert.equal(r.status, 201);
    }

    const seqs = responses.map((r) => r.body.ball.seq as number).sort((a, b) => a - b);
    assert.deepEqual(seqs, [4, 5, 6]);
  });
});
