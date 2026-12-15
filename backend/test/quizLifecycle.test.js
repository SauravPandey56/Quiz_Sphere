import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import Quiz from '../src/modules/quizzes/quiz.model.js';
import ExamDeployment from '../src/modules/quizzes/examDeployment.model.js';
import { getDeploymentState, submitForReview, approveQuiz, scheduleQuiz } from '../src/modules/quizzes/quiz.controller.js';

const makeRes = () => {
  const res = { statusCode: 200, body: null };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (data) => {
    res.body = data;
    return res;
  };
  return res;
};

describe('NEW-BUG-01: Quiz lifecycle, approval, and scheduling', () => {
  it('defaults Quiz status to DRAFT', () => {
    const quiz = new Quiz({
      title: 'Sample Quiz',
      course: '507f1f77bcf86cd799439011',
      examiner: '507f1f77bcf86cd799439012',
      totalMarks: 100
    });
    assert.equal(quiz.status, 'DRAFT');
  });

  it('does not bypass approval when a DRAFT or REVIEW quiz has future startTime', () => {
    const futureStart = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const futureEnd = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

    assert.equal(
      getDeploymentState({ startTime: futureStart, endTime: futureEnd, quiz: { status: 'DRAFT' } }),
      'DRAFT'
    );
    assert.equal(
      getDeploymentState({ startTime: futureStart, endTime: futureEnd, quiz: { status: 'REVIEW' } }),
      'REVIEW'
    );
    assert.equal(
      getDeploymentState({ startTime: futureStart, endTime: futureEnd, quiz: { status: 'APPROVED' } }),
      'SCHEDULED'
    );
  });

  it('rejects submitForReview from a non-owning examiner', async () => {
    const origDeployFindById = ExamDeployment.findById;
    const origQuizFindById = Quiz.findById;

    try {
      ExamDeployment.findById = async () => ({ _id: 'dep-1', quiz: 'quiz-1' });
      Quiz.findById = async () => ({ _id: 'quiz-1', examiner: 'examiner-owner', status: 'DRAFT' });

      const req = { params: { id: 'dep-1' }, user: { _id: 'other-examiner', role: 'examiner' } };
      const res = makeRes();
      await submitForReview(req, res);

      assert.equal(res.statusCode, 403);
      assert.equal(res.body.message, 'Not authorized');
    } finally {
      ExamDeployment.findById = origDeployFindById;
      Quiz.findById = origQuizFindById;
    }
  });

  it('rejects approveQuiz from non-admin users', async () => {
    const origDeployFindById = ExamDeployment.findById;
    const origQuizFindById = Quiz.findById;

    try {
      ExamDeployment.findById = async () => ({ _id: 'dep-1', quiz: 'quiz-1' });
      Quiz.findById = async () => ({ _id: 'quiz-1', examiner: 'examiner-owner', status: 'REVIEW' });

      const req = { params: { id: 'dep-1' }, user: { _id: 'examiner-owner', role: 'examiner' } };
      const res = makeRes();
      await approveQuiz(req, res);

      assert.equal(res.statusCode, 403);
      assert.equal(res.body.message, 'Only admin can approve');
    } finally {
      ExamDeployment.findById = origDeployFindById;
      Quiz.findById = origQuizFindById;
    }
  });

  it('allows owning examiner or admin to scheduleQuiz without mutating Quiz.status', async () => {
    const origDeployFindById = ExamDeployment.findById;

    try {
      const deploymentDoc = {
        _id: 'dep-1',
        quiz: { _id: 'quiz-1', examiner: 'examiner-owner', status: 'DRAFT' },
        startTime: null,
        endTime: null,
        status: 'DRAFT',
        save: async () => deploymentDoc
      };
      ExamDeployment.findById = () => ({
        populate: async () => deploymentDoc
      });

      const startTime = new Date(Date.now() + 3600000).toISOString();
      const endTime = new Date(Date.now() + 7200000).toISOString();
      const req = {
        params: { id: 'dep-1' },
        body: { startTime, endTime },
        user: { _id: 'examiner-owner', role: 'examiner' }
      };
      const res = makeRes();
      await scheduleQuiz(req, res);

      assert.equal(res.statusCode, 200);
      assert.equal(deploymentDoc.status, 'SCHEDULED');
      assert.equal(deploymentDoc.quiz.status, 'DRAFT');
    } finally {
      ExamDeployment.findById = origDeployFindById;
    }
  });
});
