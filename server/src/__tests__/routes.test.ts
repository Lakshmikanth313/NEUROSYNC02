import { describe, it } from 'node:test';
import assert from 'node:assert';
import request from 'supertest';
import app from '../server';

describe('Backend API Route Contract Verification', () => {
  it('GET /health should return 200 and OK status', async () => {
    const res = await request(app).get('/health');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.status, 'OK');
    assert.strictEqual(res.body.service, 'NeuroSync API Backend Server');
  });

  it('POST /api/v1/auth/send-otp should not expose demo verification', async () => {
    const res = await request(app)
      .post('/api/v1/auth/send-otp')
      .send({ identifier: 'test@example.com' });
    assert.strictEqual(res.status, 404);
  });

  it('POST /api/v1/auth/verify-otp should not accept arbitrary codes', async () => {
    const res = await request(app)
      .post('/api/v1/auth/verify-otp')
      .send({ identifier: 'test@example.com', code: '123456' });
    assert.strictEqual(res.status, 404);
  });

  it('POST /api/v1/ai/chat should not expose an unimplemented medical assistant', async () => {
    const res = await request(app)
      .post('/api/v1/ai/chat')
      .send({ message: 'What exercises can I do after a stroke?' });
    assert.strictEqual(res.status, 404);
  });

  it('GET /api/v1/patients without token should return 401 Unauthorized', async () => {
    const res = await request(app).get('/api/v1/patients');
    assert.strictEqual(res.status, 401);
    assert.strictEqual(res.body.success, false);
  });
});
