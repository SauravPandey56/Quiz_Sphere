import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

// Ensure encryption key is set before importing encryption utilities
process.env.ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import ExamDeployment from '../src/modules/quizzes/examDeployment.model.js';
import ExamSession from '../src/modules/exam-sessions/examSession.model.js';
import Question from '../src/modules/questions/question.model.js';
import { encrypt } from '../src/shared/utils/encryption.js';
import { submitAttempt } from '../src/modules/exam-sessions/session.controller.js';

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

const candidateId = new mongoose.Types.ObjectId('aaaaaaaaaaaaaaaaaaaaaaaa');
const candidateUser = {
  _id: candidateId,
  role: 'candidate',
  name: 'Candidate User'
};

// Submission now finalizes with an atomic ExamSession.findOneAndUpdate guarded
// by status 'in_progress' (E-03). This stub applies the $set to the latest
// mock session the same way MongoDB would, so the assertions below still read
// the persisted values from the session object.
let lastMockSession = null;
const origFindOneAndUpdate = ExamSession.findOneAndUpdate;
ExamSession.findOneAndUpdate = async (filter, update) => {
  const target = lastMockSession;
  if (!target || String(filter._id) !== String(target._id) || target.status !== filter.status) return null;
  Object.assign(target, update.$set);
  return target;
};
after(() => { ExamSession.findOneAndUpdate = origFindOneAndUpdate; });

function createMockSession({ attemptId, deploymentId, candidate = candidateId }) {
  const session = lastMockSession = {
    _id: attemptId,
    candidate,
    examDeployment: deploymentId,
    status: 'in_progress',
    startTime: new Date(Date.now() - 5 * 60 * 1000), // started 5 mins ago
    responses: [],
    score: 0,
    totalCorrect: 0,
    totalIncorrect: 0,
    totalNegativeMarks: 0,
    save: async function () {
      return this;
    }
  };
  return session;
}

function createMockDeployment({ deploymentId, quizId, markDistributionType = 'individual', totalMarks = 100, duration = 60 }) {
  return {
    _id: deploymentId,
    duration,
    endTime: null,
    quiz: {
      _id: quizId,
      markDistributionType,
      totalMarks,
      isActive: true,
      status: 'APPROVED',
      course: { name: 'Course 101' }
    }
  };
}

test('ISS-11: Clamps final aggregate score to 0 when penalties exceed positive marks while preserving raw metrics', async () => {
  const origSessionFindById = ExamSession.findById;
  const origDeploymentFindById = ExamDeployment.findById;
  const origQuestionFind = Question.find;

  try {
    const attemptId = new mongoose.Types.ObjectId();
    const deploymentId = new mongoose.Types.ObjectId();
    const quizId = new mongoose.Types.ObjectId();

    const q1Id = new mongoose.Types.ObjectId();
    const q2Id = new mongoose.Types.ObjectId();

    const mockSession = createMockSession({ attemptId, deploymentId });
    const mockDeployment = createMockDeployment({ deploymentId, quizId, markDistributionType: 'individual' });

    // Q1: 2 marks, -1 negative mark. Correct answer: A.
    // Q2: 2 marks, -5 negative marks. Correct answer: B.
    const mockQuestions = [
      {
        _id: q1Id,
        marks: 2,
        negativeMarks: 1,
        correctAnswerEncrypted: encrypt('A')
      },
      {
        _id: q2Id,
        marks: 2,
        negativeMarks: 5,
        correctAnswerEncrypted: encrypt('B')
      }
    ];

    ExamSession.findById = async () => mockSession;
    ExamDeployment.findById = () => ({
      populate: async () => mockDeployment
    });
    Question.find = async () => mockQuestions;

    // Candidate answered Q1 correctly (+2) and Q2 incorrectly (-5). Raw score = -3.
    const req = {
      params: { attemptId: attemptId.toString() },
      user: candidateUser,
      body: {
        responses: [
          { questionId: q1Id.toString(), selectedOption: 'A' },
          { questionId: q2Id.toString(), selectedOption: 'C' }
        ]
      }
    };
    const res = mockRes();

    await submitAttempt(req, res);

    assert.equal(res.statusCode, 200);
    // Score clamped to 0
    assert.equal(mockSession.score, 0);
    // Raw negative marks and counters preserved
    assert.equal(mockSession.totalNegativeMarks, 5);
    assert.equal(mockSession.totalCorrect, 1);
    assert.equal(mockSession.totalIncorrect, 1);

    // Individual marksAwarded preserved
    const q1Response = mockSession.responses.find(r => r.question.toString() === q1Id.toString());
    const q2Response = mockSession.responses.find(r => r.question.toString() === q2Id.toString());
    assert.equal(q1Response.marksAwarded, 2);
    assert.equal(q1Response.isCorrect, true);
    assert.equal(q2Response.marksAwarded, -5);
    assert.equal(q2Response.isCorrect, false);
  } finally {
    ExamSession.findById = origSessionFindById;
    ExamDeployment.findById = origDeploymentFindById;
    Question.find = origQuestionFind;
  }
});

test('ISS-11: Retains positive net score when positive marks exceed penalties', async () => {
  const origSessionFindById = ExamSession.findById;
  const origDeploymentFindById = ExamDeployment.findById;
  const origQuestionFind = Question.find;

  try {
    const attemptId = new mongoose.Types.ObjectId();
    const deploymentId = new mongoose.Types.ObjectId();
    const quizId = new mongoose.Types.ObjectId();

    const q1Id = new mongoose.Types.ObjectId();
    const q2Id = new mongoose.Types.ObjectId();

    const mockSession = createMockSession({ attemptId, deploymentId });
    const mockDeployment = createMockDeployment({ deploymentId, quizId, markDistributionType: 'individual' });

    // Q1: 10 marks, -2 negative. Q2: 5 marks, -2 negative.
    const mockQuestions = [
      {
        _id: q1Id,
        marks: 10,
        negativeMarks: 2,
        correctAnswerEncrypted: encrypt('A')
      },
      {
        _id: q2Id,
        marks: 5,
        negativeMarks: 2,
        correctAnswerEncrypted: encrypt('B')
      }
    ];

    ExamSession.findById = async () => mockSession;
    ExamDeployment.findById = () => ({
      populate: async () => mockDeployment
    });
    Question.find = async () => mockQuestions;

    // Q1 correct (+10), Q2 incorrect (-2). Net = 8.
    const req = {
      params: { attemptId: attemptId.toString() },
      user: candidateUser,
      body: {
        responses: [
          { questionId: q1Id.toString(), selectedOption: 'A' },
          { questionId: q2Id.toString(), selectedOption: 'D' }
        ]
      }
    };
    const res = mockRes();

    await submitAttempt(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(mockSession.score, 8);
    assert.equal(mockSession.totalNegativeMarks, 2);
    assert.equal(mockSession.totalCorrect, 1);
    assert.equal(mockSession.totalIncorrect, 1);
  } finally {
    ExamSession.findById = origSessionFindById;
    ExamDeployment.findById = origDeploymentFindById;
    Question.find = origQuestionFind;
  }
});

test('ISS-11: Unanswered empty-string or null response incurs no penalty', async () => {
  const origSessionFindById = ExamSession.findById;
  const origDeploymentFindById = ExamDeployment.findById;
  const origQuestionFind = Question.find;

  try {
    const attemptId = new mongoose.Types.ObjectId();
    const deploymentId = new mongoose.Types.ObjectId();
    const quizId = new mongoose.Types.ObjectId();

    const q1Id = new mongoose.Types.ObjectId();
    const q2Id = new mongoose.Types.ObjectId();

    const mockSession = createMockSession({ attemptId, deploymentId });
    const mockDeployment = createMockDeployment({ deploymentId, quizId, markDistributionType: 'individual' });

    const mockQuestions = [
      {
        _id: q1Id,
        marks: 4,
        negativeMarks: 2,
        correctAnswerEncrypted: encrypt('C')
      },
      {
        _id: q2Id,
        marks: 4,
        negativeMarks: 2,
        correctAnswerEncrypted: encrypt('D')
      }
    ];

    ExamSession.findById = async () => mockSession;
    ExamDeployment.findById = () => ({
      populate: async () => mockDeployment
    });
    Question.find = async () => mockQuestions;

    // Q1 unanswered (''), Q2 unanswered (null)
    const req = {
      params: { attemptId: attemptId.toString() },
      user: candidateUser,
      body: {
        responses: [
          { questionId: q1Id.toString(), selectedOption: '' },
          { questionId: q2Id.toString(), selectedOption: null }
        ]
      }
    };
    const res = mockRes();

    await submitAttempt(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(mockSession.score, 0);
    assert.equal(mockSession.totalNegativeMarks, 0);
    assert.equal(mockSession.totalCorrect, 0);
    assert.equal(mockSession.totalIncorrect, 0);

    const q1Response = mockSession.responses.find(r => r.question.toString() === q1Id.toString());
    const q2Response = mockSession.responses.find(r => r.question.toString() === q2Id.toString());
    assert.equal(q1Response.marksAwarded, 0);
    assert.equal(q1Response.isCorrect, false);
    assert.equal(q2Response.marksAwarded, 0);
    assert.equal(q2Response.isCorrect, false);
  } finally {
    ExamSession.findById = origSessionFindById;
    ExamDeployment.findById = origDeploymentFindById;
    Question.find = origQuestionFind;
  }
});

test('ISS-11: Correctly calculates marks under equal vs individual mark distributions', async () => {
  const origSessionFindById = ExamSession.findById;
  const origDeploymentFindById = ExamDeployment.findById;
  const origQuestionFind = Question.find;

  try {
    const attemptId = new mongoose.Types.ObjectId();
    const deploymentId = new mongoose.Types.ObjectId();
    const quizId = new mongoose.Types.ObjectId();

    const q1Id = new mongoose.Types.ObjectId();
    const q2Id = new mongoose.Types.ObjectId();

    // Under 'equal' distribution: totalMarks = 30, questions.length = 2 -> 15 marks per question.
    const mockSession = createMockSession({ attemptId, deploymentId });
    const mockDeployment = createMockDeployment({
      deploymentId,
      quizId,
      markDistributionType: 'equal',
      totalMarks: 30
    });

    const mockQuestions = [
      {
        _id: q1Id,
        marks: 5, // Should be ignored when equal distribution is used
        negativeMarks: 20, // Penalties exceed marks
        correctAnswerEncrypted: encrypt('A')
      },
      {
        _id: q2Id,
        marks: 5,
        negativeMarks: 20,
        correctAnswerEncrypted: encrypt('B')
      }
    ];

    ExamSession.findById = async () => mockSession;
    ExamDeployment.findById = () => ({
      populate: async () => mockDeployment
    });
    Question.find = async () => mockQuestions;

    // Q1 is correct (+15 marks), Q2 is incorrect (-20 marks).
    // Net raw score = 15 - 20 = -5. Clamped = 0.
    const req = {
      params: { attemptId: attemptId.toString() },
      user: candidateUser,
      body: {
        responses: [
          { questionId: q1Id.toString(), selectedOption: 'A' },
          { questionId: q2Id.toString(), selectedOption: 'C' }
        ]
      }
    };
    const res = mockRes();

    await submitAttempt(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(mockSession.score, 0); // clamped from -5 to 0
    assert.equal(mockSession.totalNegativeMarks, 20);
    assert.equal(mockSession.totalCorrect, 1);
    assert.equal(mockSession.totalIncorrect, 1);

    const q1Response = mockSession.responses.find(r => r.question.toString() === q1Id.toString());
    const q2Response = mockSession.responses.find(r => r.question.toString() === q2Id.toString());
    assert.equal(q1Response.marksAwarded, 15);
    assert.equal(q2Response.marksAwarded, -20);
  } finally {
    ExamSession.findById = origSessionFindById;
    ExamDeployment.findById = origDeploymentFindById;
    Question.find = origQuestionFind;
  }
});

test('ISS-11: Clamps final score to 0 when all answers are wrong, preserving total negative marks', async () => {
  const origSessionFindById = ExamSession.findById;
  const origDeploymentFindById = ExamDeployment.findById;
  const origQuestionFind = Question.find;

  try {
    const attemptId = new mongoose.Types.ObjectId();
    const deploymentId = new mongoose.Types.ObjectId();
    const quizId = new mongoose.Types.ObjectId();

    const q1Id = new mongoose.Types.ObjectId();
    const q2Id = new mongoose.Types.ObjectId();
    const q3Id = new mongoose.Types.ObjectId();

    const mockSession = createMockSession({ attemptId, deploymentId });
    const mockDeployment = createMockDeployment({ deploymentId, quizId, markDistributionType: 'individual' });

    const mockQuestions = [
      {
        _id: q1Id,
        marks: 5,
        negativeMarks: 1,
        correctAnswerEncrypted: encrypt('A')
      },
      {
        _id: q2Id,
        marks: 5,
        negativeMarks: 2,
        correctAnswerEncrypted: encrypt('B')
      },
      {
        _id: q3Id,
        marks: 5,
        negativeMarks: 3,
        correctAnswerEncrypted: encrypt('C')
      }
    ];

    ExamSession.findById = async () => mockSession;
    ExamDeployment.findById = () => ({
      populate: async () => mockDeployment
    });
    Question.find = async () => mockQuestions;

    // All wrong: Q1 ('X'), Q2 ('Y'), Q3 ('Z')
    // Raw score: -1 + -2 + -3 = -6. Clamped: 0.
    const req = {
      params: { attemptId: attemptId.toString() },
      user: candidateUser,
      body: {
        responses: [
          { questionId: q1Id.toString(), selectedOption: 'X' },
          { questionId: q2Id.toString(), selectedOption: 'Y' },
          { questionId: q3Id.toString(), selectedOption: 'Z' }
        ]
      }
    };
    const res = mockRes();

    await submitAttempt(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(mockSession.score, 0);
    assert.equal(mockSession.totalNegativeMarks, 6);
    assert.equal(mockSession.totalCorrect, 0);
    assert.equal(mockSession.totalIncorrect, 3);

    assert.equal(mockSession.responses[0].marksAwarded, -1);
    assert.equal(mockSession.responses[1].marksAwarded, -2);
    assert.equal(mockSession.responses[2].marksAwarded, -3);
  } finally {
    ExamSession.findById = origSessionFindById;
    ExamDeployment.findById = origDeploymentFindById;
    Question.find = origQuestionFind;
  }
});
