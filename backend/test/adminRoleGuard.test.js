import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-for-auth-middleware';

import { authorize } from '../src/shared/middleware/auth.js';

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    }
  };
}

// Admin-only endpoints: /api/users, /api/users/:id, /api/users/create,
// /api/users/:id/toggle-block, /api/users/performance,
// /api/feedback (GET), /api/feedback/:id (DELETE)

test('ISS-14: authorize("admin") rejects candidate with 403', () => {
  const middleware = authorize('admin');
  const req = { user: { role: 'candidate' } };
  const res = mockRes();
  let nextCalled = false;

  middleware(req, res, () => { nextCalled = true; });

  assert.equal(res.statusCode, 403);
  assert.match(res.body.message, /not authorized/i);
  assert.equal(nextCalled, false);
});

test('ISS-14: authorize("admin") rejects examiner with 403', () => {
  const middleware = authorize('admin');
  const req = { user: { role: 'examiner' } };
  const res = mockRes();
  let nextCalled = false;

  middleware(req, res, () => { nextCalled = true; });

  assert.equal(res.statusCode, 403);
  assert.match(res.body.message, /not authorized/i);
  assert.equal(nextCalled, false);
});

test('ISS-14: authorize("admin") allows admin', () => {
  const middleware = authorize('admin');
  const req = { user: { role: 'admin' } };
  const res = mockRes();
  let nextCalled = false;

  middleware(req, res, () => { nextCalled = true; });

  assert.equal(nextCalled, true);
  assert.equal(res.statusCode, 200);
});

test('ISS-14: authorize("admin", "examiner") allows examiner but rejects candidate', () => {
  const middleware = authorize('admin', 'examiner');

  const examReq = { user: { role: 'examiner' } };
  const examRes = mockRes();
  let examNext = false;
  middleware(examReq, examRes, () => { examNext = true; });
  assert.equal(examNext, true);

  const candReq = { user: { role: 'candidate' } };
  const candRes = mockRes();
  let candNext = false;
  middleware(candReq, candRes, () => { candNext = true; });
  assert.equal(candRes.statusCode, 403);
  assert.equal(candNext, false);
});
