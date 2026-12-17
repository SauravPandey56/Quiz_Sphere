import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-for-auth-middleware';

import User from '../src/modules/users/user.model.js';
import { protect } from '../src/shared/middleware/auth.js';
import { updateProfile } from '../src/modules/users/user.controller.js';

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

test('ISS-17: protect rejects token issued before passwordChangedAt', async () => {
  const origFindById = User.findById;
  const userId = new mongoose.Types.ObjectId();
  const issuedAtSec = Math.floor(Date.now() / 1000) - 60;
  const token = jwt.sign({ id: userId.toString(), iat: issuedAtSec }, process.env.JWT_SECRET);

  User.findById = () => ({
    select: () => ({ lean: async () => ({
      _id: userId,
      role: 'candidate',
      isActive: true,
      passwordChangedAt: new Date((issuedAtSec + 30) * 1000)
    }) })
  });

  try {
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = mockRes();
    let nextCalled = false;

    await protect(req, res, () => { nextCalled = true; });

    assert.equal(res.statusCode, 401);
    assert.match(res.body.message, /password recently changed/i);
    assert.equal(nextCalled, false);
  } finally {
    User.findById = origFindById;
  }
});

test('ISS-17: protect allows token issued at or after passwordChangedAt', async () => {
  const origFindById = User.findById;
  const userId = new mongoose.Types.ObjectId();
  const issuedAtSec = Math.floor(Date.now() / 1000);
  const token = jwt.sign({ id: userId.toString(), iat: issuedAtSec }, process.env.JWT_SECRET);

  User.findById = () => ({
    select: () => ({ lean: async () => ({
      _id: userId,
      role: 'candidate',
      isActive: true,
      passwordChangedAt: new Date((issuedAtSec - 10) * 1000)
    }) })
  });

  try {
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = mockRes();
    let nextCalled = false;

    await protect(req, res, () => { nextCalled = true; });

    assert.equal(res.statusCode, 200);
    assert.equal(nextCalled, true);
  } finally {
    User.findById = origFindById;
  }
});

test('ISS-17: protect remains backward-compatible when passwordChangedAt is unset', async () => {
  const origFindById = User.findById;
  const userId = new mongoose.Types.ObjectId();
  const token = jwt.sign({ id: userId.toString() }, process.env.JWT_SECRET);

  User.findById = () => ({
    select: () => ({ lean: async () => ({
      _id: userId,
      role: 'examiner',
      isActive: true
    }) })
  });

  try {
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = mockRes();
    let nextCalled = false;

    await protect(req, res, () => { nextCalled = true; });

    assert.equal(res.statusCode, 200);
    assert.equal(nextCalled, true);
  } finally {
    User.findById = origFindById;
  }
});

test('ISS-17: updateProfile sets passwordChangedAt only when password is updated', async () => {
  const origFindById = User.findById;
  const mockUser = {
    _id: 'user-1',
    name: 'Old Name',
    email: 'user@example.com',
    role: 'candidate',
    save: async function () { return this; }
  };
  User.findById = async () => mockUser;

  try {
    // Profile update without password change should not set passwordChangedAt
    const res1 = mockRes();
    await updateProfile({ user: { _id: 'user-1' }, body: { name: 'New Name' } }, res1);
    assert.equal(res1.statusCode, 200);
    assert.equal(mockUser.passwordChangedAt, undefined);

    // Password change should set passwordChangedAt
    const res2 = mockRes();
    await updateProfile({ user: { _id: 'user-1' }, body: { password: 'Strong@123' } }, res2);
    assert.equal(res2.statusCode, 200);
    assert.ok(mockUser.passwordChangedAt instanceof Date);
  } finally {
    User.findById = origFindById;
  }
});
