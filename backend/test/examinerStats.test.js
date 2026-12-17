import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

import Quiz from '../src/modules/quizzes/quiz.model.js';
import ExamDeployment from '../src/modules/quizzes/examDeployment.model.js';
import ExamSession from '../src/modules/exam-sessions/examSession.model.js';
import { getExaminerStats } from '../src/modules/quizzes/quiz.controller.js';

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

function chainableLean(result) {
  return {
    select() {
      return this;
    },
    lean: async () => result
  };
}

test('ISS-15: getExaminerStats scopes query by examiner quiz ownership and computes real stats', async () => {
  const examinerId = new mongoose.Types.ObjectId();
  const quiz1Id = new mongoose.Types.ObjectId();
  const quiz2Id = new mongoose.Types.ObjectId();
  const dep1Id = new mongoose.Types.ObjectId();
  const dep2Id = new mongoose.Types.ObjectId();
  const cand1Id = new mongoose.Types.ObjectId();
  const cand2Id = new mongoose.Types.ObjectId();

  const origQuizFind = Quiz.find;
  const origDepFind = ExamDeployment.find;
  const origSessionFind = ExamSession.find;

  let capturedQuizFilter = null;
  let capturedDepFilter = null;
  let capturedSessionFilter = null;

  Quiz.find = (filter) => {
    capturedQuizFilter = filter;
    return chainableLean([
      { _id: quiz1Id, totalMarks: 100 },
      { _id: quiz2Id, totalMarks: 50 }
    ]);
  };
  ExamDeployment.find = (filter) => {
    capturedDepFilter = filter;
    return chainableLean([
      { _id: dep1Id, quiz: quiz1Id },
      { _id: dep2Id, quiz: quiz2Id }
    ]);
  };
  ExamSession.find = (filter) => {
    capturedSessionFilter = filter;
    return chainableLean([
      { candidate: cand1Id, score: 80, examDeployment: dep1Id }, // 80%
      { candidate: cand1Id, score: 40, examDeployment: dep2Id }, // 80%
      { candidate: cand2Id, score: 50, examDeployment: dep1Id }  // 50%
    ]);
  };

  try {
    const req = { user: { _id: examinerId, role: 'examiner' } };
    const res = mockRes();

    await getExaminerStats(req, res);

    assert.equal(res.statusCode, 200);
    // Scoped to the examiner's own quizzes, and only approved ones count (E-02 follow-up).
    assert.deepEqual(capturedQuizFilter, { examiner: examinerId, status: 'APPROVED' });
    assert.deepEqual(capturedDepFilter, { quiz: { $in: [quiz1Id, quiz2Id] } });
    assert.deepEqual(capturedSessionFilter, {
      examDeployment: { $in: [dep1Id, dep2Id] },
      status: { $in: ['submitted', 'auto_submitted'] }
    });
    assert.equal(res.body.totalStudents, 2);
    assert.equal(res.body.totalAttempts, 3);
    assert.equal(res.body.avgScore, '70%'); // (80 + 80 + 50) / 3 = 70%
  } finally {
    Quiz.find = origQuizFind;
    ExamDeployment.find = origDepFind;
    ExamSession.find = origSessionFind;
  }
});

test('ISS-15: getExaminerStats returns zeros when examiner owns no quizzes', async () => {
  const examinerId = new mongoose.Types.ObjectId();
  const origQuizFind = Quiz.find;

  Quiz.find = () => chainableLean([]);

  try {
    const req = { user: { _id: examinerId, role: 'examiner' } };
    const res = mockRes();

    await getExaminerStats(req, res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, {
      totalStudents: 0,
      totalAttempts: 0,
      avgScore: '0%'
    });
  } finally {
    Quiz.find = origQuizFind;
  }
});

test('ISS-15: getExaminerStats allows admin global scope without examiner filter', async () => {
  const adminId = new mongoose.Types.ObjectId();
  const origQuizFind = Quiz.find;
  let capturedQuizFilter = null;

  Quiz.find = (filter) => {
    capturedQuizFilter = filter;
    return chainableLean([]);
  };

  try {
    const req = { user: { _id: adminId, role: 'admin' } };
    const res = mockRes();

    await getExaminerStats(req, res);

    assert.equal(res.statusCode, 200);
    // Only approved quizzes count toward statistics (E-02 follow-up).
    assert.deepEqual(capturedQuizFilter, { status: 'APPROVED' });
  } finally {
    Quiz.find = origQuizFind;
  }
});
