import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { MatchFormat, MatchStatus, UserRole } from '@prisma/client';
import { createApp } from '../src/app.js';
import { disconnectDatabase, prisma } from '../src/config/db.js';
import {
  buildDeterministicCommentary,
  buildDeterministicInningsSummary,
} from '../src/services/ai.service.js';
import { signAccessToken } from '../src/utils/jwt.js';

const app = createApp();
const runId = Date.now();
const testMatchId = `ai-test-${runId}`;
const adminEmail = `ai-admin-${runId}@krikbuzz.test`;

let adminToken = '';

before(async () => {
  const ind = await prisma.team.findUnique({ where: { code: 'IND' } });
  const aus = await prisma.team.findUnique({ where: { code: 'AUS' } });
  assert.ok(ind && aus, 'Seeded IND and AUS teams must exist');

  await prisma.match.create({
    data: {
      id: testMatchId,
      title: 'AI Grounding Test Match',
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

  const admin = await prisma.user.create({
    data: { email: adminEmail, passwordHash: 'x', name: 'AI Admin', role: UserRole.admin },
  });
  adminToken = signAccessToken({ sub: admin.id, email: admin.email, role: admin.role });
});

after(async () => {
  await prisma.match.deleteMany({ where: { id: testMatchId } });
  await prisma.user.deleteMany({ where: { email: adminEmail } });
  await disconnectDatabase();
});

describe('AI Commentary & Summary Unit Tests (Phase 14 & G2)', () => {
  it('generates grounded one-line commentary for six, wide, and wicket', () => {
    const six = buildDeterministicCommentary({
      innings: 1,
      over: 1,
      ballInOver: 1,
      bowlerName: 'Starc',
      strikerName: 'Rohit',
      runsOffBat: 6,
      extraRuns: 0,
      totalRuns: 6,
      extraType: 'none',
      isWicket: false,
      wicketType: null,
    });
    assert.match(six, /SIX/i);
    assert.match(six, /Rohit/);
    assert.match(six, /Starc/);

    const wicket = buildDeterministicCommentary({
      innings: 1,
      over: 1,
      ballInOver: 2,
      bowlerName: 'Starc',
      strikerName: 'Rohit',
      runsOffBat: 0,
      extraRuns: 0,
      totalRuns: 0,
      extraType: 'none',
      isWicket: true,
      wicketType: 'bowled',
    });
    assert.match(wicket, /WICKET/i);
    assert.match(wicket, /bowled/i);
  });

  it('builds a 3-highlight grounded innings summary', () => {
    const summary = buildDeterministicInningsSummary(
      1,
      'India',
      180,
      5,
      '20.0',
      { name: 'Virat Kohli', runs: 72, balls: 45, fours: 7, sixes: 2, strikeRate: 160, isOut: true },
      { name: 'Pat Cummins', overs: '4.0', runsConceded: 28, wickets: 2, economy: 7 }
    );
    const lines = summary.split('\n');
    assert.equal(lines.length, 3);
    assert.match(summary, /180\/5/);
    assert.match(summary, /Virat Kohli/);
    assert.match(summary, /72/);
    assert.match(summary, /Pat Cummins/);
  });
});

describe('Ask the Match API Contract & Guardrails (Phase 15)', () => {
  it('answers top scorer and run rate strictly from stored DB data and refuses unanswerable queries', async () => {
    const bad = await request(app)
      .post(`/api/matches/${testMatchId}/ask`)
      .send({ question: '' });
    assert.equal(bad.status, 400);

    // Simulate 3 balls: 4, 6, wicket (total = 10/1 in 0.3 -> RR = 20)
    const b1 = await request(app)
      .post(`/api/matches/${testMatchId}/simulate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ runsOffBat: 4, extraType: 'none', isWicket: false });
    const b2 = await request(app)
      .post(`/api/matches/${testMatchId}/simulate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ runsOffBat: 6, extraType: 'none', isWicket: false });
    const b3 = await request(app)
      .post(`/api/matches/${testMatchId}/simulate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ runsOffBat: 0, extraType: 'none', isWicket: true, wicketType: 'bowled' });

    assert.equal(b1.status, 201);
    assert.equal(b2.status, 201);
    assert.equal(b3.status, 201);
    const openerName = b1.body.ball.striker.name as string;

    const topRes = await request(app)
      .post(`/api/matches/${testMatchId}/ask`)
      .send({ question: 'Who is the top scorer?' });
    assert.equal(topRes.status, 200);
    assert.ok(topRes.body.answer.includes(openerName));
    assert.ok(topRes.body.answer.includes('10'));

    const rrRes = await request(app)
      .post(`/api/matches/${testMatchId}/ask`)
      .send({ question: 'What is the current run rate?' });
    assert.equal(rrRes.status, 200);
    assert.ok(rrRes.body.answer.includes('20'));

    const tossRes = await request(app)
      .post(`/api/matches/${testMatchId}/ask`)
      .send({ question: 'Who won the toss?' });
    assert.equal(tossRes.status, 200);
    assert.match(tossRes.body.answer, /can't answer/i);

    const weatherRes = await request(app)
      .post(`/api/matches/${testMatchId}/ask`)
      .send({ question: 'What is the weather forecast at the stadium?' });
    assert.equal(weatherRes.status, 200);
    assert.match(weatherRes.body.answer, /can't answer/i);
  });
});
