// Phase E — unit tests for the hardening fixes (no database; models stubbed).
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

process.env.JWT_SECRET ||= 'unit-secret';

import { sendErrorResponse } from '../src/shared/errors/sendErrorResponse.js';
import { ServiceError } from '../src/shared/errors/ServiceError.js';
import { errorHandler } from '../src/shared/middleware/errorHandler.js';
import { authenticateUser, registerUserAccount } from '../src/modules/auth/auth.service.js';
import {
  extendExamDuration,
  approveQuizDeployment,
  toggleExamPause,
  handleQuizUpdatePermission,
  updateQuizAndDeployment
} from '../src/modules/quizzes/quiz.service.js';
import { listAttemptsForUser } from '../src/modules/exam-sessions/session.service.js';
import { createOrReactivateCourse } from '../src/modules/courses/course.service.js';
import { createFeedback } from '../src/modules/feedback/feedback.service.js';
import { createOrReactivateSetting } from '../src/modules/settings/setting.service.js';
import User from '../src/modules/users/user.model.js';
import Quiz from '../src/modules/quizzes/quiz.model.js';
import ExamDeployment from '../src/modules/quizzes/examDeployment.model.js';
import ExamSession from '../src/modules/exam-sessions/examSession.model.js';
import Course from '../src/modules/courses/course.model.js';
import Feedback from '../src/modules/feedback/feedback.model.js';
import SystemSetting from '../src/modules/settings/systemSetting.model.js';

const restores = [];
const stub = (obj, key, value) => {
  const original = obj[key];
  obj[key] = value;
  restores.push(() => { obj[key] = original; });
};
afterEach(() => { while (restores.length) restores.pop()(); });

const mockRes = () => {
  const res = { statusCode: null, body: null };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (body) => { res.body = body; return res; };
  return res;
};

const silenceConsoleError = () => stub(console, 'error', () => {});

describe('sendErrorResponse', () => {
  it('passes through 4xx ServiceErrors with their message and extra body', () => {
    const res = mockRes();
    sendErrorResponse(res, new ServiceError(409, 'Busy'), undefined, { errors: [1] });
    assert.equal(res.statusCode, 409);
    assert.deepEqual(res.body, { message: 'Busy', errors: [1] });
  });

  it('maps Mongoose CastError to 400 without echoing the model name', () => {
    const res = mockRes();
    const castError = new mongoose.Error.CastError('ObjectId', 'not-an-id', '_id');
    sendErrorResponse(res, castError);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.message, 'Invalid value for _id');
  });

  it('maps ValidationError to 400 naming only the fields', () => {
    const res = mockRes();
    const err = new mongoose.Error.ValidationError();
    err.errors = { semester: {}, role: {} };
    sendErrorResponse(res, err);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.message, 'Invalid value for: semester, role');
  });

  it('maps duplicate-key errors to 409', () => {
    const res = mockRes();
    sendErrorResponse(res, Object.assign(new Error('E11000 duplicate key error collection: users'), { code: 11000 }));
    assert.equal(res.statusCode, 409);
    assert.doesNotMatch(res.body.message, /E11000|collection/);
  });

  it('hides unexpected error messages behind a generic 500 (or the given fallback)', () => {
    silenceConsoleError();
    const res = mockRes();
    sendErrorResponse(res, new TypeError("Cannot read properties of null (reading 'quiz')"));
    assert.equal(res.statusCode, 500);
    assert.deepEqual(res.body, { message: 'Internal server error' });
    const res2 = mockRes();
    sendErrorResponse(res2, new Error('db down'), 'Unable to start exam');
    assert.deepEqual(res2.body, { message: 'Unable to start exam' });
  });

  it('does not trust a 5xx statusCode message', () => {
    silenceConsoleError();
    const res = mockRes();
    sendErrorResponse(res, new ServiceError(500, 'internal detail'));
    assert.equal(res.statusCode, 500);
    assert.equal(res.body.message, 'Internal server error');
  });
});

describe('errorHandler middleware', () => {
  it('returns exposed 4xx parser errors with their message', () => {
    const res = mockRes();
    errorHandler(Object.assign(new Error('request entity too large'), { status: 413, expose: true }), {}, res, () => {});
    assert.equal(res.statusCode, 413);
    assert.equal(res.body.message, 'request entity too large');
  });

  it('never exposes unexposed errors', () => {
    silenceConsoleError();
    const res = mockRes();
    errorHandler(new Error('secret internals'), {}, res, () => {});
    assert.equal(res.statusCode, 500);
    assert.equal(res.body.message, 'Internal server error');
  });
});

describe('auth input hardening', () => {
  it('login rejects operator objects and non-strings before querying', async () => {
    let queried = false;
    stub(User, 'findOne', async () => { queried = true; return null; });
    for (const [email, password] of [[{ $ne: null }, 'x'], ['a@b.co', { $ne: null }], ['', 'x'], ['a@b.co', '']]) {
      await assert.rejects(authenticateUser(email, password), (e) => e.statusCode === 400);
    }
    assert.equal(queried, false);
  });

  it('register rejects unknown roles and non-string emails with 400', async () => {
    stub(User, 'findOne', async () => null);
    await assert.rejects(registerUserAccount({ email: 'a@b.co', password: 'Valid-Pass1!', role: 'superadmin' }), (e) => e.statusCode === 400);
    await assert.rejects(registerUserAccount({ email: { $ne: null }, password: 'Valid-Pass1!' }), (e) => e.statusCode === 400);
    await assert.rejects(registerUserAccount({ email: 'a@b.co', password: 'Valid-Pass1!', role: 'admin' }), (e) => e.statusCode === 403);
  });
});

describe('quiz admin controls', () => {
  const admin = { _id: new mongoose.Types.ObjectId(), role: 'admin' };
  const makeDeployment = (overrides = {}) => {
    const dep = {
      _id: new mongoose.Types.ObjectId(),
      duration: 60,
      startTime: new Date('2030-01-01T10:00:00Z'),
      endTime: new Date('2030-01-01T11:00:00Z'),
      quiz: { _id: new mongoose.Types.ObjectId(), title: 'T' },
      saved: false,
      save: async () => { dep.saved = true; },
      ...overrides,
    };
    return dep;
  };
  const stubFind = (dep) => stub(ExamDeployment, 'findById', () => {
    const p = Promise.resolve(dep);
    p.populate = async () => dep;
    return p;
  });

  it('extend coerces a numeric string instead of concatenating it', async () => {
    const dep = makeDeployment();
    stubFind(dep);
    await extendExamDuration(dep._id, admin, '5');
    assert.equal(dep.duration, 65);
    assert.equal(dep.endTime.toISOString(), '2030-01-01T11:05:00.000Z');
  });

  it('extend rejects non-positive or non-numeric values without saving', async () => {
    for (const value of ['abc', 0, -10, undefined, null, {}]) {
      const dep = makeDeployment();
      stubFind(dep);
      await assert.rejects(extendExamDuration(dep._id, admin, value), (e) => e.statusCode === 400, String(value));
      assert.equal(dep.saved, false);
      assert.equal(dep.duration, 60);
    }
  });

  it('extend derives the end from start + duration when endTime is unset', async () => {
    const dep = makeDeployment({ endTime: undefined });
    stubFind(dep);
    await extendExamDuration(dep._id, admin, 10);
    assert.equal(dep.endTime.toISOString(), '2030-01-01T11:10:00.000Z');
  });

  it('extend refuses an exam that has no schedule', async () => {
    const dep = makeDeployment({ endTime: undefined, startTime: undefined });
    stubFind(dep);
    await assert.rejects(extendExamDuration(dep._id, admin, 10), (e) => e.statusCode === 400);
  });

  it('admin controls return 404 for a missing deployment instead of crashing', async () => {
    stubFind(null);
    await assert.rejects(approveQuizDeployment('x', admin), (e) => e.statusCode === 404);
    await assert.rejects(toggleExamPause('x', admin), (e) => e.statusCode === 404);
    await assert.rejects(handleQuizUpdatePermission('x', admin, 'granted'), (e) => e.statusCode === 404);
    await assert.rejects(updateQuizAndDeployment('x', admin, {}), (e) => e.statusCode === 404);
  });

  it('returns 404 when the deployment exists but its quiz was deleted', async () => {
    const dep = makeDeployment({ quiz: new mongoose.Types.ObjectId() });
    stubFind(dep);
    stub(Quiz, 'findById', async () => null);
    await assert.rejects(approveQuizDeployment(dep._id, admin), (e) => e.statusCode === 404);
  });
});

describe('attempt list scoping', () => {
  const captureSessionQuery = () => {
    const captured = {};
    stub(ExamSession, 'find', (query) => {
      captured.query = query;
      const chain = { populate: () => chain, then: (resolve) => resolve([]) };
      return chain;
    });
    return captured;
  };

  it('examiners only get attempts on deployments of quizzes they own', async () => {
    const examinerId = new mongoose.Types.ObjectId();
    const quizId = new mongoose.Types.ObjectId();
    const depId = new mongoose.Types.ObjectId();
    let quizFilter; let depFilter;
    stub(Quiz, 'find', (f) => { quizFilter = f; return { distinct: async () => [quizId] }; });
    stub(ExamDeployment, 'find', (f) => { depFilter = f; return { distinct: async () => [depId] }; });
    const captured = captureSessionQuery();
    await listAttemptsForUser({ _id: examinerId, role: 'examiner' });
    assert.deepEqual(quizFilter, { examiner: examinerId });
    assert.deepEqual(depFilter, { quiz: { $in: [quizId] } });
    assert.deepEqual(captured.query, { examDeployment: { $in: [depId] } });
  });

  it('candidates get their own, admins get everything, unknown roles are refused', async () => {
    const id = new mongoose.Types.ObjectId();
    let captured = captureSessionQuery();
    await listAttemptsForUser({ _id: id, role: 'candidate' });
    assert.deepEqual(captured.query, { candidate: id });
    restores.pop()();
    captured = captureSessionQuery();
    await listAttemptsForUser({ _id: id, role: 'admin' });
    assert.deepEqual(captured.query, {});
    await assert.rejects(listAttemptsForUser({ _id: id, role: 'guest' }), (e) => e.statusCode === 403);
  });
});

describe('string-only inputs for courses, feedback and settings', () => {
  it('course name must be a non-empty string; no query is made otherwise', async () => {
    let queried = false;
    stub(Course, 'findOne', async () => { queried = true; return null; });
    for (const name of [{ $ne: null }, '', '   ', 42, undefined]) {
      await assert.rejects(createOrReactivateCourse({ name }), (e) => e.statusCode === 400);
    }
    await assert.rejects(createOrReactivateCourse({ name: 'Ok', description: { x: 1 } }), (e) => e.statusCode === 400);
    assert.equal(queried, false);
  });

  it('feedback requires text name/email/message and a text subject if given', async () => {
    let created = false;
    stub(Feedback, 'create', async (doc) => { created = true; return doc; });
    await assert.rejects(createFeedback({ name: { $gt: '' }, email: 'a@b.co', message: 'm' }), (e) => e.statusCode === 400);
    await assert.rejects(createFeedback({ name: 'n', email: 'a@b.co', message: '  ' }), (e) => e.statusCode === 400);
    await assert.rejects(createFeedback({ name: 'n', email: 'a@b.co', message: 'm', subject: [] }), (e) => e.statusCode === 400);
    assert.equal(created, false);
    await createFeedback({ name: 'n', email: 'a@b.co', message: 'm' });
    assert.equal(created, true);
  });

  it('settings require string type and value', async () => {
    stub(SystemSetting, 'findOne', async () => { throw new Error('should not query'); });
    await assert.rejects(createOrReactivateSetting({ type: { $ne: 1 }, value: 'x' }), (e) => e.statusCode === 400);
    await assert.rejects(createOrReactivateSetting({ type: 'campus', value: '' }), (e) => e.statusCode === 400);
  });
});
