import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { UserRole } from '@prisma/client';
import { createApp } from '../src/app.js';
import { disconnectDatabase, prisma } from '../src/config/db.js';
import { signAccessToken } from '../src/utils/jwt.js';

const app = createApp();
const runId = Date.now();
const fanEmail = `fan-test-${runId}@krikbuzz.test`;
const adminEmail = `admin-test-${runId}@krikbuzz.test`;
const password = 'StrongPassword123!';

let fanToken = '';

after(async () => {
  await prisma.user.deleteMany({
    where: {
      email: { in: [fanEmail, adminEmail] },
    },
  });
  await disconnectDatabase();
});

describe('Auth & RBAC Contract (Phase 04)', () => {
  it('rejects invalid signup payload with 400', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      email: 'not-an-email',
      password: '123',
      name: 'A',
    });

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  });

  it('signs up a fan user, forces role=fan, and returns { token, user } without passwordHash', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      email: fanEmail,
      password,
      name: 'Test Fan',
      role: 'admin', // Attempted privilege escalation must be ignored
    });

    assert.equal(res.status, 201);
    assert.ok(typeof res.body.token === 'string' && res.body.token.length > 20);
    assert.equal(res.body.user.email, fanEmail);
    assert.equal(res.body.user.name, 'Test Fan');
    assert.equal(res.body.user.role, 'fan');
    assert.equal('passwordHash' in res.body.user, false);

    fanToken = res.body.token;
  });

  it('rejects duplicate signup email with 409', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      email: fanEmail,
      password,
      name: 'Duplicate Fan',
    });

    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'CONFLICT');
  });

  it('logs in with valid credentials and rejects wrong password with 401', async () => {
    const bad = await request(app).post('/api/auth/login').send({
      email: fanEmail,
      password: 'WrongPassword!',
    });
    assert.equal(bad.status, 401);

    const ok = await request(app).post('/api/auth/login').send({
      email: fanEmail,
      password,
    });
    assert.equal(ok.status, 200);
    assert.ok(typeof ok.body.token === 'string');
    assert.equal(ok.body.user.email, fanEmail);
  });

  it('protects GET /api/auth/me with Bearer JWT', async () => {
    const missing = await request(app).get('/api/auth/me');
    assert.equal(missing.status, 401);

    const invalid = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    assert.equal(invalid.status, 401);

    const ok = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${fanToken}`);
    assert.equal(ok.status, 200);
    assert.equal(ok.body.user.email, fanEmail);
  });

  it('enforces admin role on GET /api/auth/admin-check (403 for fan, 200 for admin)', async () => {
    const denied = await request(app)
      .get('/api/auth/admin-check')
      .set('Authorization', `Bearer ${fanToken}`);
    assert.equal(denied.status, 403);
    assert.equal(denied.body.error.code, 'FORBIDDEN');

    // Create a temporary admin directly in DB to verify server-side role enforcement
    const admin = await prisma.user.create({
      data: {
        email: adminEmail,
        passwordHash: 'not-used-for-direct-token-test',
        name: 'Test Admin',
        role: UserRole.admin,
      },
    });
    const adminToken = signAccessToken({
      sub: admin.id,
      email: admin.email,
      role: admin.role,
    });

    const allowed = await request(app)
      .get('/api/auth/admin-check')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(allowed.status, 200);
    assert.equal(allowed.body.ok, true);
    assert.equal(allowed.body.role, 'admin');
  });
});
