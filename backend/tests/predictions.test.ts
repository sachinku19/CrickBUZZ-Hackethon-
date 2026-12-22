import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { MatchFormat, MatchStatus, UserRole } from '@prisma/client';
import { createApp } from '../src/app.js';
import { disconnectDatabase, prisma } from '../src/config/db.js';
import {
  bucketFromRuns,
  calculatePredictionPoints,
} from '../src/services/prediction.service.js';
import { signAccessToken } from '../src/utils/jwt.js';

const app = createApp();
const runId = Date.now();
const testMatchId = `pred-test-${runId}`;
const fan1Email = `pred-fan1-${runId}@krikbuzz.test`;
const fan2Email = `pred-fan2-${runId}@krikbuzz.test`;
const fan3Email = `pred-fan3-${runId}@krikbuzz.test`;
const adminEmail = `pred-admin-${runId}@krikbuzz.test`;

let fan1Token = '';
let fan2Token = '';
let fan3Token = '';
let adminToken = '';

before(async () => {
  const ind = await prisma.team.findUnique({ where: { code: 'IND' } });
  const aus = await prisma.team.findUnique({ where: { code: 'AUS' } });
  assert.ok(ind && aus, 'Seeded IND and AUS teams must exist');

  await prisma.match.create({
    data: {
      id: testMatchId,
      title: 'Prediction Scoring Test Match',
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

  const [f1, f2, f3, admin] = await Promise.all([
    prisma.user.create({ data: { email: fan1Email, passwordHash: 'x', name: 'Exact Fan', role: UserRole.fan } }),
    prisma.user.create({ data: { email: fan2Email, passwordHash: 'x', name: 'Low Fan', role: UserRole.fan } }),
    prisma.user.create({ data: { email: fan3Email, passwordHash: 'x', name: 'High Fan', role: UserRole.fan } }),
    prisma.user.create({ data: { email: adminEmail, passwordHash: 'x', name: 'Pred Admin', role: UserRole.admin } }),
  ]);

  fan1Token = signAccessToken({ sub: f1.id, email: f1.email, role: f1.role });
  fan2Token = signAccessToken({ sub: f2.id, email: f2.email, role: f2.role });
  fan3Token = signAccessToken({ sub: f3.id, email: f3.email, role: f3.role });
  adminToken = signAccessToken({ sub: admin.id, email: admin.email, role: admin.role });
});

after(async () => {
  await prisma.match.deleteMany({ where: { id: testMatchId } });
  await prisma.user.deleteMany({
    where: { email: { in: [fan1Email, fan2Email, fan3Email, adminEmail] } },
  });
  await disconnectDatabase();
});

describe('Prediction Bucket & Scoring Unit Tests (Phase 11)', () => {
  it('maps runs to buckets and awards 10 / 3 / 0 points accurately', () => {
    assert.equal(bucketFromRuns(0), '0-5');
    assert.equal(bucketFromRuns(5), '0-5');
    assert.equal(bucketFromRuns(6), '6-10');
    assert.equal(bucketFromRuns(10), '6-10');
    assert.equal(bucketFromRuns(11), '11+');

    assert.equal(calculatePredictionPoints('0-5', 4), 10);
    assert.equal(calculatePredictionPoints('0-5', 7), 3);
    assert.equal(calculatePredictionPoints('0-5', 14), 0);
    assert.equal(calculatePredictionPoints('6-10', 8), 10);
    assert.equal(calculatePredictionPoints('6-10', 12), 3);
    assert.equal(calculatePredictionPoints('11+', 2), 0);
  });
});

describe('Predictions & Leaderboard API Contract (Phases 11–12)', () => {
  it('validates auth (401), bucket enum (400), prevents duplicates (409), and locks started overs (409)', async () => {
    const unauth = await request(app)
      .post(`/api/matches/${testMatchId}/predictions`)
      .send({ innings: 1, over: 1, bucket: '0-5' });
    assert.equal(unauth.status, 401);

    const badBucket = await request(app)
      .post(`/api/matches/${testMatchId}/predictions`)
      .set('Authorization', `Bearer ${fan1Token}`)
      .send({ innings: 1, over: 1, bucket: '100+' });
    assert.equal(badBucket.status, 400);

    // Valid predictions before over 1 starts:
    // fan1 -> 6-10 (exact for 8 runs -> 10 pts)
    // fan2 -> 0-5  (adjacent -> 3 pts)
    // fan3 -> 11+  (adjacent -> 3 pts)
    const p1 = await request(app)
      .post(`/api/matches/${testMatchId}/predictions`)
      .set('Authorization', `Bearer ${fan1Token}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    assert.equal(p1.status, 201);
    assert.equal(p1.body.prediction.bucket, '6-10');

    // Duplicate prediction for same over -> 409 Conflict
    const dup = await request(app)
      .post(`/api/matches/${testMatchId}/predictions`)
      .set('Authorization', `Bearer ${fan1Token}`)
      .send({ innings: 1, over: 1, bucket: '0-5' });
    assert.equal(dup.status, 409);

    const p2 = await request(app)
      .post(`/api/matches/${testMatchId}/predictions`)
      .set('Authorization', `Bearer ${fan2Token}`)
      .send({ innings: 1, over: 1, bucket: '0-5' });
    const p3 = await request(app)
      .post(`/api/matches/${testMatchId}/predictions`)
      .set('Authorization', `Bearer ${fan3Token}`)
      .send({ innings: 1, over: 1, bucket: '11+' });
    assert.equal(p2.status, 201);
    assert.equal(p3.status, 201);

    // Bowl first legal ball of over 1 (4 runs)
    const ball1 = await request(app)
      .post(`/api/matches/${testMatchId}/simulate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ runsOffBat: 4, extraType: 'none', isWicket: false });
    assert.equal(ball1.status, 201);

    // Now over 1 is LOCKED -> late prediction must return 409!
    const locked = await request(app)
      .post(`/api/matches/${testMatchId}/predictions`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    assert.equal(locked.status, 409);
  });

  it('scores predictions atomically when over 1 completes and updates leaderboard', async () => {
    // Remaining 5 legal balls of over 1: 1+1+1+1+0 = 4 runs -> total over 1 = 8 runs (bucket 6-10)
    const deliveries = [1, 1, 1, 1, 0];
    let lastRes = null;
    for (const runs of deliveries) {
      lastRes = await request(app)
        .post(`/api/matches/${testMatchId}/simulate`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ runsOffBat: runs, extraType: 'none', isWicket: false });
      assert.equal(lastRes.status, 201);
    }

    assert.ok(lastRes?.body.scoredOver, '6th legal ball should return scoredOver summary');
    assert.equal(lastRes.body.scoredOver.actualRuns, 8);
    assert.equal(lastRes.body.scoredOver.bucket, '6-10');
    assert.equal(lastRes.body.scoredOver.scoredCount, 3);

    const lb = await request(app).get(`/api/matches/${testMatchId}/leaderboard`);
    assert.equal(lb.status, 200);
    assert.equal(lb.body.leaderboard.length, 3);
    assert.equal(lb.body.leaderboard[0].name, 'Exact Fan');
    assert.equal(lb.body.leaderboard[0].points, 10);
    assert.equal(lb.body.leaderboard[0].exactHits, 1);
    assert.equal(lb.body.leaderboard[1].points, 3);
    assert.equal(lb.body.leaderboard[2].points, 3);
  });
});
