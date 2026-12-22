import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { MatchFormat, MatchStatus, ModerationStatus, UserRole } from '@prisma/client';
import { createApp } from '../src/app.js';
import { disconnectDatabase, prisma } from '../src/config/db.js';
import { signAccessToken } from '../src/utils/jwt.js';

const app = createApp();
const runId = Date.now();
const testMatchId = `admin-test-${runId}`;
const fanEmail = `admin-fan-${runId}@krikbuzz.test`;
const adminEmail = `admin-user-${runId}@krikbuzz.test`;

let fanToken = '';
let adminToken = '';
let samplePlayerId = 0;

before(async () => {
  const ind = await prisma.team.findUnique({
    where: { code: 'IND' },
    include: { players: { take: 1 } },
  });
  const aus = await prisma.team.findUnique({ where: { code: 'AUS' } });
  assert.ok(ind && aus && ind.players[0], 'Seeded teams and players must exist');
  samplePlayerId = ind.players[0].id;

  await prisma.match.create({
    data: {
      id: testMatchId,
      title: 'Admin RBAC Test Match',
      format: MatchFormat.T20,
      oversPerInnings: 20,
      status: MatchStatus.upcoming,
      currentInnings: 1,
      lastSeq: 0,
      isDemo: false,
      teamAId: ind.id,
      teamBId: aus.id,
      innings1BattingTeamId: ind.id,
      innings2BattingTeamId: aus.id,
    },
  });

  const [fan, admin] = await Promise.all([
    prisma.user.create({ data: { email: fanEmail, passwordHash: 'x', name: 'Normal Fan', role: UserRole.fan } }),
    prisma.user.create({ data: { email: adminEmail, passwordHash: 'x', name: 'Site Admin', role: UserRole.admin } }),
  ]);

  await prisma.chatMessage.create({
    data: {
      matchId: testMatchId,
      userId: fan.id,
      text: 'blocked test message',
      moderationStatus: ModerationStatus.blocked,
      moderationReason: 'Test audit entry',
    },
  });

  fanToken = signAccessToken({ sub: fan.id, email: fan.email, role: fan.role });
  adminToken = signAccessToken({ sub: admin.id, email: admin.email, role: admin.role });
});

after(async () => {
  await prisma.match.deleteMany({ where: { id: testMatchId } });
  await prisma.user.deleteMany({ where: { email: { in: [fanEmail, adminEmail] } } });
  await disconnectDatabase();
});

describe('Admin API & Upload Validation Contract (Phase 16)', () => {
  it('blocks unauthenticated (401) and fan (403) requests across admin endpoints', async () => {
    const unauth = await request(app).get('/api/admin/teams');
    assert.equal(unauth.status, 401);

    const fanTeams = await request(app)
      .get('/api/admin/teams')
      .set('Authorization', `Bearer ${fanToken}`);
    assert.equal(fanTeams.status, 403);

    const fanStatus = await request(app)
      .patch(`/api/admin/matches/${testMatchId}/status`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ status: 'live' });
    assert.equal(fanStatus.status, 403);

    const fanBlocked = await request(app)
      .get('/api/admin/moderation/blocked')
      .set('Authorization', `Bearer ${fanToken}`);
    assert.equal(fanBlocked.status, 403);
  });

  it('allows admin to list teams, update match status, and inspect blocked chat audit logs', async () => {
    const teamsRes = await request(app)
      .get('/api/admin/teams')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(teamsRes.status, 200);
    assert.ok(teamsRes.body.teams.some((t: { code: string; players: unknown[] }) => t.code === 'IND' && t.players.length === 11));

    const statusRes = await request(app)
      .patch(`/api/admin/matches/${testMatchId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'live' });
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.body.match.status, 'live');

    const auditRes = await request(app)
      .get(`/api/admin/moderation/blocked?matchId=${testMatchId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(auditRes.status, 200);
    assert.equal(auditRes.body.messages.length, 1);
    assert.equal(auditRes.body.messages[0].text, 'blocked test message');
  });

  it('rejects missing file and non-image MIME types with 400 on player image upload', async () => {
    const missing = await request(app)
      .post(`/api/admin/players/${samplePlayerId}/image`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(missing.status, 400);

    const badMime = await request(app)
      .post(`/api/admin/players/${samplePlayerId}/image`)
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('image', Buffer.from('not an image'), {
        filename: 'evil.txt',
        contentType: 'text/plain',
      });
    assert.equal(badMime.status, 400);
  });
});
