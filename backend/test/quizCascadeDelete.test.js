import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

import ExamDeployment from '../src/modules/quizzes/examDeployment.model.js';
import Quiz from '../src/modules/quizzes/quiz.model.js';
import Question from '../src/modules/questions/question.model.js';
import { deleteQuiz } from '../src/modules/quizzes/quiz.controller.js';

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

const adminUser = {
  _id: new mongoose.Types.ObjectId('111111111111111111111111'),
  role: 'admin',
  name: 'Admin User'
};

const owningExaminer = {
  _id: new mongoose.Types.ObjectId('222222222222222222222222'),
  role: 'examiner',
  name: 'Owning Examiner'
};

const otherExaminer = {
  _id: new mongoose.Types.ObjectId('333333333333333333333333'),
  role: 'examiner',
  name: 'Other Examiner'
};

const candidateUser = {
  _id: new mongoose.Types.ObjectId('444444444444444444444444'),
  role: 'candidate',
  name: 'Candidate User'
};

test('ISS-10: deleteQuiz returns 404 if deployment does not exist', async () => {
  const origFindById = ExamDeployment.findById;
  try {
    ExamDeployment.findById = () => ({
      populate: async () => null
    });

    const req = {
      params: { id: new mongoose.Types.ObjectId().toString() },
      user: adminUser
    };
    const res = mockRes();

    await deleteQuiz(req, res);

    assert.equal(res.statusCode, 404);
    assert.equal(res.body.message, 'Not found');
  } finally {
    ExamDeployment.findById = origFindById;
  }
});

test('ISS-10: deleteQuiz rejects unauthorized user (candidate or non-owning examiner) with 403', async () => {
  const origFindById = ExamDeployment.findById;
  try {
    const deploymentId = new mongoose.Types.ObjectId();
    const quizId = new mongoose.Types.ObjectId();

    const fakeDeployment = {
      _id: deploymentId,
      quiz: {
        _id: quizId,
        examiner: owningExaminer._id
      },
      deleteOne: async () => {}
    };

    ExamDeployment.findById = () => ({
      populate: async () => fakeDeployment
    });

    // 1. Non-owning examiner
    const reqOther = {
      params: { id: deploymentId.toString() },
      user: otherExaminer
    };
    const resOther = mockRes();
    await deleteQuiz(reqOther, resOther);
    assert.equal(resOther.statusCode, 403);
    assert.equal(resOther.body.message, 'Not authorized');

    // 2. Candidate
    const reqCandidate = {
      params: { id: deploymentId.toString() },
      user: candidateUser
    };
    const resCandidate = mockRes();
    await deleteQuiz(reqCandidate, resCandidate);
    assert.equal(resCandidate.statusCode, 403);
    assert.equal(resCandidate.body.message, 'Not authorized');
  } finally {
    ExamDeployment.findById = origFindById;
  }
});

test('ISS-10: deleteQuiz performs cascade deletion of Questions, Quiz, and ExamDeployment', async () => {
  const origFindById = ExamDeployment.findById;
  const origQuizDelete = Quiz.findByIdAndDelete;
  const origQuestionDeleteMany = Question.deleteMany;

  try {
    const deploymentId = new mongoose.Types.ObjectId();
    const quizId = new mongoose.Types.ObjectId();

    let deploymentDeleted = false;
    let deletedQuizId = null;
    let deletedQuestionsFilter = null;

    const fakeDeployment = {
      _id: deploymentId,
      quiz: {
        _id: quizId,
        examiner: owningExaminer._id
      },
      deleteOne: async () => {
        deploymentDeleted = true;
      }
    };

    ExamDeployment.findById = () => ({
      populate: async () => fakeDeployment
    });

    Quiz.findByIdAndDelete = async (id) => {
      deletedQuizId = id;
      return { _id: id };
    };

    Question.deleteMany = async (filter) => {
      deletedQuestionsFilter = filter;
      return { deletedCount: 15 };
    };

    const req = {
      params: { id: deploymentId.toString() },
      user: adminUser
    };
    const res = mockRes();

    await deleteQuiz(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.message, 'Quiz deleted successfully');
    assert.equal(deploymentDeleted, true, 'ExamDeployment must be deleted');
    assert.equal(String(deletedQuizId), String(quizId), 'Associated Quiz must be deleted');
    assert.deepEqual(
      deletedQuestionsFilter,
      { quiz: quizId },
      'Associated Questions must be cascade-deleted with exact quiz filter'
    );
  } finally {
    ExamDeployment.findById = origFindById;
    Quiz.findByIdAndDelete = origQuizDelete;
    Question.deleteMany = origQuestionDeleteMany;
  }
});

test('ISS-10: Questions belonging to other quizzes remain untouched during cascade deletion', async () => {
  const origFindById = ExamDeployment.findById;
  const origQuizDelete = Quiz.findByIdAndDelete;
  const origQuestionDeleteMany = Question.deleteMany;

  try {
    const targetQuizId = new mongoose.Types.ObjectId('aaaaaaaaaaaaaaaaaaaaaaaa');
    const otherQuizId = new mongoose.Types.ObjectId('bbbbbbbbbbbbbbbbbbbbbbbb');
    const deploymentId = new mongoose.Types.ObjectId();

    let simulatedQuestionStore = [
      { _id: 'q1', quiz: targetQuizId, text: 'Question 1 for Target Quiz' },
      { _id: 'q2', quiz: targetQuizId, text: 'Question 2 for Target Quiz' },
      { _id: 'q3', quiz: otherQuizId, text: 'Question 3 for Other Quiz' },
      { _id: 'q4', quiz: otherQuizId, text: 'Question 4 for Other Quiz' }
    ];

    const fakeDeployment = {
      _id: deploymentId,
      quiz: { _id: targetQuizId, examiner: adminUser._id },
      deleteOne: async () => {}
    };

    ExamDeployment.findById = () => ({
      populate: async () => fakeDeployment
    });
    Quiz.findByIdAndDelete = async () => {};

    Question.deleteMany = async (filter) => {
      // Simulate MongoDB query filter execution
      assert.ok(filter.quiz, 'Must specify quiz filter');
      simulatedQuestionStore = simulatedQuestionStore.filter(
        q => String(q.quiz) !== String(filter.quiz)
      );
      return { acknowledged: true };
    };

    const req = {
      params: { id: deploymentId.toString() },
      user: adminUser
    };
    const res = mockRes();

    await deleteQuiz(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(simulatedQuestionStore.length, 2, 'Only other quiz questions should remain');
    assert.ok(
      simulatedQuestionStore.every(q => String(q.quiz) === String(otherQuizId)),
      'Remaining questions must belong exclusively to the other quiz'
    );
  } finally {
    ExamDeployment.findById = origFindById;
    Quiz.findByIdAndDelete = origQuizDelete;
    Question.deleteMany = origQuestionDeleteMany;
  }
});
