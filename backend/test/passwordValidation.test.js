import test from 'node:test';
import assert from 'node:assert/strict';

import User from '../src/modules/users/user.model.js';
import { validatePassword, PASSWORD_MESSAGE } from '../src/shared/utils/validatePassword.js';
import { registerUser } from '../src/modules/auth/auth.controller.js';
import { updateProfile, createUserByAdmin } from '../src/modules/users/user.controller.js';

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

test('ISS-16: validatePassword enforces 8+ chars with upper, lower, digit, and special char', () => {
  assert.equal(validatePassword('Strong@123'), true);
  assert.equal(validatePassword('123456'), false);
  assert.equal(validatePassword('weakpass'), false);
  assert.equal(validatePassword('WeakPass1'), false);
  assert.equal(validatePassword('weak@123'), false);
  assert.equal(validatePassword(''), false);
  assert.equal(validatePassword(null), false);
});

test('ISS-16: registerUser rejects weak password with shared message', async () => {
  const req = {
    body: {
      name: 'Test User',
      email: 'test@example.com',
      password: 'password123',
      role: 'candidate'
    }
  };
  const res = mockRes();

  await registerUser(req, res);

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.message, PASSWORD_MESSAGE);
});

test('ISS-16: updateProfile rejects weak password with shared message', async () => {
  const origFindById = User.findById;
  User.findById = async () => ({
    _id: 'user-1',
    name: 'Test User',
    save: async function () { return this; }
  });

  try {
    const req = {
      user: { _id: 'user-1' },
      body: { password: 'password123' }
    };
    const res = mockRes();

    await updateProfile(req, res);

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.message, PASSWORD_MESSAGE);
  } finally {
    User.findById = origFindById;
  }
});

test('ISS-16: createUserByAdmin rejects weak or missing password with shared message', async () => {
  const req = {
    body: {
      name: 'Admin Created',
      email: 'created@example.com',
      password: 'short',
      role: 'examiner'
    }
  };
  const res = mockRes();

  await createUserByAdmin(req, res);

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.message, PASSWORD_MESSAGE);
});
