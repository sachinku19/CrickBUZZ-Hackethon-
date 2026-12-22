import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { MatchFormat, MatchStatus, UserRole } from '@prisma/client';
import { createApp } from '../src/app.js';
import { disconnectDatabase, prisma } from '../src/config/db.js';
import { chatRateLimiter } from '../src/services/chat.service.js';
import { SlidingWindowRateLimiter } from '../src/services/rate-limit.service.js';
import { runRuleBasedModeration } from '../src/services/ai.service.js';
import { signAccessToken } from '../src/utils/jwt.js';

const app = createApp();
const runId = Date.now();
const testMatchId = `chat-test-${runId}`;
const fanEmail = `chat-fan-${runId}@krikbuzz.test`;
const rateFanEmail = `chat-rate-${runId}@krikbuzz.test`;

let fanToken = '';
let rateFanToken = '';

before(async () => {
  const ind = await prisma.team.findUnique({ where: { code: 'IND' } });
  const aus = await prisma.team.findUnique({ where: { code: 'AUS' } });
  assert.ok(ind && aus, 'Seeded IND and AUS teams must exist');

  await prisma.match.create({
    data: {
      id: testMatchId,
      title: 'Chat Moderation Test Match',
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

  const [fan, rateFan] = await Promise.all([
    prisma.user.create({ data: { email: fanEmail, passwordHash: 'x', name: 'Chat Fan', role: UserRole.fan } }),
    prisma.user.create({ data: { email: rateFanEmail, passwordHash: 'x', name: 'Rate Fan', role: UserRole.fan } }),
  ]);

  fanToken = signAccessToken({ sub: fan.id, email: fan.email, role: fan.role });
  rateFanToken = signAccessToken({ sub: rateFan.id, email: rateFan.email, role: rateFan.role });
});

after(async () => {
  chatRateLimiter.clear();
  await prisma.match.deleteMany({ where: { id: testMatchId } });
  await prisma.user.deleteMany({ where: { email: { in: [fanEmail, rateFanEmail] } } });
  await disconnectDatabase();
});

describe('Rate Limiter & Moderation Unit Tests (Phase 13)', () => {
  it('allows 5 events per 10 seconds, blocks the 6th, and resets after window', () => {
    const limiter = new SlidingWindowRateLimiter(5, 10_000);
    const t0 = 1_000_000;

    for (let i = 0; i < 5; i += 1) {
      assert.equal(limiter.check('u1', t0 + i * 100).allowed, true);
    }
    const blocked = limiter.check('u1', t0 + 500);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterMs > 0);

    // After 10 seconds, window slides open again.
    assert.equal(limiter.check('u1', t0 + 10_001).allowed, true);
  });

  it('flags abusive text in rule-based pre-filter while allowing sports banter', () => {
    assert.equal(runRuleBasedModeration('What a massive six by Kohli!'), null);
    const hit = runRuleBasedModeration('you are a fucking idiot');
    assert.ok(hit && hit.allowed === false);
  });
});

describe('Fan Chat API Contract (Phase 13)', () => {
  it('requires auth (401), saves approved chat (201), and blocks abuse with HTTP 422', async () => {
    const unauth = await request(app)
      .post(`/api/matches/${testMatchId}/chat`)
      .send({ text: 'Hello!' });
    assert.equal(unauth.status, 401);

    const ok = await request(app)
      .post(`/api/matches/${testMatchId}/chat`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'Come on India, great bowling!' });
    assert.equal(ok.status, 201);
    assert.equal(ok.body.message.text, 'Come on India, great bowling!');

    const blocked = await request(app)
      .post(`/api/matches/${testMatchId}/chat`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'I will kill you after the match' });
    assert.equal(blocked.status, 422);

    const history = await request(app).get(`/api/matches/${testMatchId}/chat`);
    assert.equal(history.status, 200);
    assert.equal(history.body.messages.length, 1);
    assert.equal(history.body.messages[0].text, 'Come on India, great bowling!');
  });

  it('enforces 5 messages per 10 seconds rate limit with HTTP 429', async () => {
    for (let i = 1; i <= 5; i += 1) {
      const res = await request(app)
        .post(`/api/matches/${testMatchId}/chat`)
        .set('Authorization', `Bearer ${rateFanToken}`)
        .send({ text: `Cheer #${i}` });
      assert.equal(res.status, 201);
    }

    const sixth = await request(app)
      .post(`/api/matches/${testMatchId}/chat`)
      .set('Authorization', `Bearer ${rateFanToken}`)
      .send({ text: 'Cheer #6 too fast' });
    assert.equal(sixth.status, 429);
    assert.equal(sixth.body.error.code, 'RATE_LIMITED');
  });
});
