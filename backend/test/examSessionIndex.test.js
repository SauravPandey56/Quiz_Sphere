import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

import ExamSession from '../src/modules/exam-sessions/examSession.model.js';
import ExamDeployment from '../src/modules/quizzes/examDeployment.model.js';
import { startAttempt } from '../src/modules/exam-sessions/session.controller.js';

// ── 1. Schema-level index verification ─────────────────────────────

test('NEW-DATA-01: ExamSession schema defines a partial unique index on { candidate, examDeployment } for in_progress status', () => {
  const indexes = ExamSession.schema.indexes();
  const match = indexes.find(([fields, opts]) =>
    fields.candidate === 1 &&
    fields.examDeployment === 1 &&
    opts.unique === true &&
    opts.partialFilterExpression?.status === 'in_progress'
  );
  assert.ok(match, 'Partial unique compound index must exist on { candidate: 1, examDeployment: 1 } with status: in_progress');
});

test('NEW-DATA-01: partial unique index allows multiple completed sessions (retakes)', () => {
  const indexes = ExamSession.schema.indexes();
  const match = indexes.find(([fields, opts]) =>
    fields.candidate === 1 &&
    fields.examDeployment === 1 &&
    opts.unique === true
  );
  assert.ok(match, 'Compound index must exist');
  const [, opts] = match;
  assert.equal(opts.partialFilterExpression.status, 'in_progress',
    'Index must only cover in_progress documents — submitted/auto_submitted (retakes) must be excluded');
});

// ── 2. startAttempt E11000 handling (stubbed) ──────────────────────

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; return this; }
  };
}

const fakeDeploymentId = new mongoose.Types.ObjectId();
const fakeQuizId = new mongoose.Types.ObjectId();
const fakeCandidateId = new mongoose.Types.ObjectId();

// Build a deployment that passes isCandidateEligible (no targeting fields)
// and getDeploymentWindowState (returns 'LIVE') without stubbing ES modules.
function makeFakeDeployment(overrides = {}) {
  return {
    _id: fakeDeploymentId,
    quiz: { _id: fakeQuizId, isActive: true, status: 'APPROVED' },
    duration: 60,
    // Window: started 30 min ago, ends 30 min from now → LIVE
    startTime: new Date(Date.now() - 30 * 60 * 1000),
    endTime: new Date(Date.now() + 30 * 60 * 1000),
    maxAttempts: 1,
    allowRetake: false,
    status: 'LIVE',
    isPaused: false,
    // No targeting fields → isCandidateEligible always passes
    ...overrides,
  };
}

// Save originals for safe restore.
const origCreate = ExamSession.create.bind(ExamSession);
const origFindOne = ExamSession.findOne.bind(ExamSession);
const origCountDocuments = ExamSession.countDocuments.bind(ExamSession);
const origFindById = ExamDeployment.findById.bind(ExamDeployment);

function stubCommon(deployment) {
  ExamDeployment.findById = () => ({
    populate: () => Promise.resolve(deployment)
  });
  ExamSession.countDocuments = async () => 0;
}

function restoreAll() {
  ExamSession.create = origCreate;
  ExamSession.findOne = origFindOne;
  ExamSession.countDocuments = origCountDocuments;
  ExamDeployment.findById = origFindById;
}

test('NEW-DATA-01: startAttempt returns 409 when ExamSession.create throws E11000 (duplicate key)', async () => {
  const deployment = makeFakeDeployment();
  stubCommon(deployment);

  const existingSession = {
    _id: new mongoose.Types.ObjectId(),
    candidate: fakeCandidateId,
    examDeployment: fakeDeploymentId,
    status: 'in_progress',
  };

  // Track findOne calls: first is the active-session guard (returns null),
  // second is the post-E11000 lookup (returns the winning session).
  let findOneCalls = 0;
  ExamSession.findOne = async () => {
    findOneCalls++;
    if (findOneCalls <= 1) return null;  // guard before create
    return existingSession;              // recovery after E11000
  };

  const dupError = new Error('E11000 duplicate key error');
  dupError.code = 11000;
  ExamSession.create = async () => { throw dupError; };

  try {
    const req = {
      body: { deploymentId: fakeDeploymentId.toString() },
      user: { _id: fakeCandidateId }
    };
    const res = mockRes();
    await startAttempt(req, res);

    assert.equal(res.statusCode, 409);
    assert.equal(res.body.status, 'in_progress');
  } finally {
    restoreAll();
  }
});

test('NEW-DATA-01: startAttempt creates session normally when no duplicate exists', async () => {
  const deployment = makeFakeDeployment({ maxAttempts: 3 });
  stubCommon(deployment);

  const createdSession = {
    _id: new mongoose.Types.ObjectId(),
    candidate: fakeCandidateId,
    examDeployment: fakeDeploymentId,
    status: 'in_progress',
    toObject() { return { ...this }; }
  };

  ExamSession.findOne = async () => null;
  ExamSession.create = async () => createdSession;

  try {
    const req = {
      body: { deploymentId: fakeDeploymentId.toString() },
      user: { _id: fakeCandidateId }
    };
    const res = mockRes();
    await startAttempt(req, res);

    assert.equal(res.statusCode, 201);
    assert.equal(String(res.body.deploymentId), String(fakeDeploymentId));
    assert.equal(String(res.body.quizId), String(fakeQuizId));
  } finally {
    restoreAll();
  }
});

test('NEW-DATA-01: startAttempt non-duplicate create errors propagate as 500', async () => {
  const deployment = makeFakeDeployment();
  stubCommon(deployment);

  ExamSession.findOne = async () => null;
  const dbError = new Error('disk full');
  dbError.code = 99999;
  ExamSession.create = async () => { throw dbError; };

  try {
    const req = {
      body: { deploymentId: fakeDeploymentId.toString() },
      user: { _id: fakeCandidateId }
    };
    const res = mockRes();
    await startAttempt(req, res);

    assert.equal(res.statusCode, 500);
    assert.equal(res.body.message, 'Unable to start exam');
  } finally {
    restoreAll();
  }
});
