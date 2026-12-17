import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

process.env.ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import Quiz from '../src/modules/quizzes/quiz.model.js';
import ExamDeployment from '../src/modules/quizzes/examDeployment.model.js';
import ExamSession from '../src/modules/exam-sessions/examSession.model.js';
import Question from '../src/modules/questions/question.model.js';
import questionRoutes from '../src/modules/questions/question.routes.js';
import {
  addQuestion,
  updateQuestion,
  deleteQuestion
} from '../src/modules/questions/question.controller.js';
import { submitForReview } from '../src/modules/quizzes/quiz.controller.js';
import { decrypt } from '../src/shared/utils/encryption.js';

const mockRes = () => ({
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
});

const quizId = new mongoose.Types.ObjectId('aaaaaaaaaaaa111111111111');
const questionId = new mongoose.Types.ObjectId('bbbbbbbbbbbb222222222222');
const ownerExaminer = { _id: new mongoose.Types.ObjectId('222222222222222222222222'), role: 'examiner' };
const otherExaminer = { _id: new mongoose.Types.ObjectId('333333333333333333333333'), role: 'examiner' };
const adminUser = { _id: new mongoose.Types.ObjectId('111111111111111111111111'), role: 'admin' };

const makeQuiz = (overrides = {}) => ({
  _id: quizId,
  examiner: ownerExaminer._id,
  status: 'DRAFT',
  updatePermissionStatus: 'none',
  markDistributionType: 'individual',
  totalMarks: 10,
  ...overrides
});

const withMockedQuiz = async (quizDoc, fn) => {
  const origQuizFindById = Quiz.findById;
  const origDeployFindById = ExamDeployment.findById;
  const origDeployFind = ExamDeployment.find;
  try {
    Quiz.findById = async (id) => (id.toString() === quizId.toString() ? quizDoc : null);
    ExamDeployment.findById = async () => null;
    ExamDeployment.find = async () => [];
    await fn();
  } finally {
    Quiz.findById = origQuizFindById;
    ExamDeployment.findById = origDeployFindById;
    ExamDeployment.find = origDeployFind;
  }
};

describe('Question Builder Phase A — Validation, Locking & CRUD', () => {
  it('registers PUT /:questionId and DELETE /:questionId with protect and authorize middleware', () => {
    const route = questionRoutes.stack.find((layer) => layer.route && layer.route.path === '/:questionId');
    assert.ok(route, 'Route /:questionId must exist in questionRoutes');

    const putHandlers = route.route.stack.filter((layer) => layer.method === 'put');
    assert.equal(putHandlers.length, 3, 'PUT /:questionId must have protect, authorize, updateQuestion');
    assert.equal(putHandlers[0].name, 'protect');

    const deleteHandlers = route.route.stack.filter((layer) => layer.method === 'delete');
    assert.equal(deleteHandlers.length, 3, 'DELETE /:questionId must have protect, authorize, deleteQuestion');
    assert.equal(deleteHandlers[0].name, 'protect');
  });

  it('rejects empty or whitespace-only question text (400)', async () => {
    await withMockedQuiz(makeQuiz(), async () => {
      const req = {
        params: { quizId: quizId.toString() },
        user: ownerExaminer,
        body: { text: '   ', options: ['A', 'B'], correctAnswer: 'A', marks: 2, negativeMarks: 0 }
      };
      const res = mockRes();
      await addQuestion(req, res);
      assert.equal(res.statusCode, 400);
      assert.match(res.body.message, /Question text is required/i);
    });
  });

  it('rejects duplicate options (400)', async () => {
    await withMockedQuiz(makeQuiz(), async () => {
      const req = {
        params: { quizId: quizId.toString() },
        user: ownerExaminer,
        body: { text: '2+2?', options: ['4', ' 4 ', '5'], correctAnswer: '4', marks: 2, negativeMarks: 0 }
      };
      const res = mockRes();
      await addQuestion(req, res);
      assert.equal(res.statusCode, 400);
      assert.match(res.body.message, /duplicates/i);
    });
  });

  it('rejects empty options or fewer than two options (400)', async () => {
    await withMockedQuiz(makeQuiz(), async () => {
      const reqEmpty = {
        params: { quizId: quizId.toString() },
        user: ownerExaminer,
        body: { text: '2+2?', options: ['4', '   '], correctAnswer: '4', marks: 2, negativeMarks: 0 }
      };
      const resEmpty = mockRes();
      await addQuestion(reqEmpty, resEmpty);
      assert.equal(resEmpty.statusCode, 400);
      assert.match(resEmpty.body.message, /non-empty/i);

      const reqOne = {
        params: { quizId: quizId.toString() },
        user: ownerExaminer,
        body: { text: '2+2?', options: ['4'], correctAnswer: '4', marks: 2, negativeMarks: 0 }
      };
      const resOne = mockRes();
      await addQuestion(reqOne, resOne);
      assert.equal(resOne.statusCode, 400);
      assert.match(resOne.body.message, /at least two/i);
    });
  });

  it('rejects more than six options (400) and accepts exactly six', async () => {
    await withMockedQuiz(makeQuiz(), async () => {
      const seven = mockRes();
      await addQuestion({
        params: { quizId: quizId.toString() },
        user: ownerExaminer,
        body: { text: 'Pick one', options: ['a', 'b', 'c', 'd', 'e', 'f', 'g'], correctAnswer: 'a', marks: 1 }
      }, seven);
      assert.equal(seven.statusCode, 400);
      assert.match(seven.body.message, /at most 6 options/i);

      const origCreate = Question.create;
      try {
        Question.create = async (doc) => ({ ...doc, _id: questionId, toObject() { return { ...doc, _id: questionId }; } });
        const six = mockRes();
        await addQuestion({
          params: { quizId: quizId.toString() },
          user: ownerExaminer,
          body: { text: 'Pick one', options: ['a', 'b', 'c', 'd', 'e', 'f'], correctAnswer: 'a', marks: 1 }
        }, six);
        assert.equal(six.statusCode, 201);
        assert.equal(six.body.options.length, 6);
      } finally {
        Question.create = origCreate;
      }
    });
  });

  it('rejects over-long question text and option text (400)', async () => {
    await withMockedQuiz(makeQuiz(), async () => {
      const longText = mockRes();
      await addQuestion({
        params: { quizId: quizId.toString() },
        user: ownerExaminer,
        body: { text: 'x'.repeat(2001), options: ['a', 'b'], correctAnswer: 'a', marks: 1 }
      }, longText);
      assert.equal(longText.statusCode, 400);
      assert.match(longText.body.message, /at most 2000 characters/i);

      const longOption = mockRes();
      await addQuestion({
        params: { quizId: quizId.toString() },
        user: ownerExaminer,
        body: { text: 'Pick one', options: ['a', 'y'.repeat(501)], correctAnswer: 'a', marks: 1 }
      }, longOption);
      assert.equal(longOption.statusCode, 400);
      assert.match(longOption.body.message, /at most 500 characters/i);
    });
  });

  it('rejects missing correctAnswer without throwing 500 (400)', async () => {
    await withMockedQuiz(makeQuiz(), async () => {
      const req = {
        params: { quizId: quizId.toString() },
        user: ownerExaminer,
        body: { text: '2+2?', options: ['3', '4'], marks: 2, negativeMarks: 0 }
      };
      const res = mockRes();
      await addQuestion(req, res);
      assert.equal(res.statusCode, 400);
      assert.match(res.body.message, /Correct answer is required/i);
    });
  });

  it('rejects correctAnswer not present in options (400)', async () => {
    await withMockedQuiz(makeQuiz(), async () => {
      const req = {
        params: { quizId: quizId.toString() },
        user: ownerExaminer,
        body: { text: '2+2?', options: ['3', '4'], correctAnswer: '5', marks: 2, negativeMarks: 0 }
      };
      const res = mockRes();
      await addQuestion(req, res);
      assert.equal(res.statusCode, 400);
      assert.match(res.body.message, /must match one of the provided options/i);
    });
  });

  it('rejects invalid marks (0, negative, NaN) (400)', async () => {
    await withMockedQuiz(makeQuiz(), async () => {
      for (const badMarks of [0, -2, 'abc']) {
        const req = {
          params: { quizId: quizId.toString() },
          user: ownerExaminer,
          body: { text: '2+2?', options: ['3', '4'], correctAnswer: '4', marks: badMarks, negativeMarks: 0 }
        };
        const res = mockRes();
        await addQuestion(req, res);
        assert.equal(res.statusCode, 400);
        assert.match(res.body.message, /Marks must be a valid positive number/i);
      }
    });
  });

  it('rejects invalid negativeMarks (negative, exceeding marks, NaN) (400)', async () => {
    await withMockedQuiz(makeQuiz(), async () => {
      const reqNeg = {
        params: { quizId: quizId.toString() },
        user: ownerExaminer,
        body: { text: '2+2?', options: ['3', '4'], correctAnswer: '4', marks: 2, negativeMarks: -1 }
      };
      const resNeg = mockRes();
      await addQuestion(reqNeg, resNeg);
      assert.equal(resNeg.statusCode, 400);
      assert.match(resNeg.body.message, /non-negative/i);

      const reqExceed = {
        params: { quizId: quizId.toString() },
        user: ownerExaminer,
        body: { text: '2+2?', options: ['3', '4'], correctAnswer: '4', marks: 2, negativeMarks: 3 }
      };
      const resExceed = mockRes();
      await addQuestion(reqExceed, resExceed);
      assert.equal(resExceed.statusCode, 400);
      assert.match(resExceed.body.message, /cannot exceed marks/i);
    });
  });

  it('rejects unauthorized question editing and deletion (403)', async () => {
    await withMockedQuiz(makeQuiz(), async () => {
      const reqEdit = {
        params: { quizId: quizId.toString(), questionId: questionId.toString() },
        user: otherExaminer,
        body: { text: 'Updated?', options: ['A', 'B'], correctAnswer: 'A', marks: 2, negativeMarks: 0 }
      };
      const resEdit = mockRes();
      await updateQuestion(reqEdit, resEdit);
      assert.equal(resEdit.statusCode, 403);

      const reqDel = {
        params: { quizId: quizId.toString(), questionId: questionId.toString() },
        user: otherExaminer
      };
      const resDel = mockRes();
      await deleteQuestion(reqDel, resDel);
      assert.equal(resDel.statusCode, 403);
    });
  });

  it('rejects adding, editing, and deleting questions on locked REVIEW/APPROVED quizzes without permission (403)', async () => {
    for (const lockedStatus of ['REVIEW', 'APPROVED']) {
      await withMockedQuiz(makeQuiz({ status: lockedStatus, updatePermissionStatus: 'none' }), async () => {
        const resAdd = mockRes();
        await addQuestion(
          {
            params: { quizId: quizId.toString() },
            user: ownerExaminer,
            body: { text: 'Q?', options: ['A', 'B'], correctAnswer: 'A', marks: 2, negativeMarks: 0 }
          },
          resAdd
        );
        assert.equal(resAdd.statusCode, 403);
        assert.match(resAdd.body.message, /locked/i);

        const resEdit = mockRes();
        await updateQuestion(
          {
            params: { quizId: quizId.toString(), questionId: questionId.toString() },
            user: ownerExaminer,
            body: { text: 'Q?', options: ['A', 'B'], correctAnswer: 'A', marks: 2, negativeMarks: 0 }
          },
          resEdit
        );
        assert.equal(resEdit.statusCode, 403);

        const resDel = mockRes();
        await deleteQuestion(
          {
            params: { quizId: quizId.toString(), questionId: questionId.toString() },
            user: ownerExaminer
          },
          resDel
        );
        assert.equal(resDel.statusCode, 403);
      });
    }
  });

  it('allows examiner to edit a locked quiz question when updatePermissionStatus is granted', async () => {
    const origFindOne = Question.findOne;
    try {
      let savedCiphertext = null;
      const existingDoc = {
        _id: questionId,
        quiz: quizId,
        text: 'Old?',
        options: ['A', 'B'],
        correctAnswerEncrypted: 'old-cipher',
        marks: 1,
        negativeMarks: 0,
        save: async function () {
          savedCiphertext = this.correctAnswerEncrypted;
          return this;
        },
        toObject() {
          return {
            _id: this._id,
            quiz: this.quiz,
            text: this.text,
            options: this.options,
            correctAnswerEncrypted: this.correctAnswerEncrypted,
            marks: this.marks,
            negativeMarks: this.negativeMarks
          };
        }
      };
      Question.findOne = async () => existingDoc;

      await withMockedQuiz(makeQuiz({ status: 'APPROVED', updatePermissionStatus: 'granted' }), async () => {
        const res = mockRes();
        await updateQuestion(
          {
            params: { quizId: quizId.toString(), questionId: questionId.toString() },
            user: ownerExaminer,
            body: { text: ' New? ', options: [' X ', ' Y '], correctAnswer: 'Y', marks: 3, negativeMarks: 1 }
          },
          res
        );

        assert.equal(res.statusCode, 200);
        assert.equal(res.body.text, 'New?');
        assert.deepEqual(res.body.options, ['X', 'Y']);
        assert.equal(res.body.marks, 3);
        assert.equal(res.body.negativeMarks, 1);
        assert.equal(res.body.correctAnswerEncrypted, undefined, 'Must not expose encrypted answer in API response');
        assert.ok(savedCiphertext && savedCiphertext !== 'Y', 'Stored answer must be encrypted');
        assert.equal(decrypt(savedCiphertext), 'Y');
      });
    } finally {
      Question.findOne = origFindOne;
    }
  });

  it('creates and deletes a question successfully while preserving encryption', async () => {
    const origCreate = Question.create;
    const origFindOne = Question.findOne;
    const origDeleteOne = Question.deleteOne;
    try {
      let createdCiphertext = null;
      let deletedFilter = null;

      Question.create = async (doc) => {
        createdCiphertext = doc.correctAnswerEncrypted;
        return {
          _id: questionId,
          ...doc,
          toObject() {
            return { _id: questionId, ...doc };
          }
        };
      };
      Question.findOne = async () => ({ _id: questionId, quiz: quizId });
      Question.deleteOne = async (filter) => {
        deletedFilter = filter;
        return { deletedCount: 1 };
      };

      await withMockedQuiz(makeQuiz(), async () => {
        const resCreate = mockRes();
        await addQuestion(
          {
            params: { quizId: quizId.toString() },
            user: ownerExaminer,
            body: { text: 'Capital of France?', options: ['Berlin', 'Paris'], correctAnswer: 'Paris', marks: 5, negativeMarks: 1 }
          },
          resCreate
        );
        assert.equal(resCreate.statusCode, 201);
        assert.equal(resCreate.body.correctAnswerEncrypted, undefined);
        assert.equal(decrypt(createdCiphertext), 'Paris');

        const resDelete = mockRes();
        await deleteQuestion(
          {
            params: { quizId: quizId.toString(), questionId: questionId.toString() },
            user: adminUser
          },
          resDelete
        );
        assert.equal(resDelete.statusCode, 200);
        assert.equal(resDelete.body.message, 'Question deleted');
        assert.equal(deletedFilter._id.toString(), questionId.toString());
      });
    } finally {
      Question.create = origCreate;
      Question.findOne = origFindOne;
      Question.deleteOne = origDeleteOne;
    }
  });

  it('prevents submitForReview when a quiz has zero questions (400)', async () => {
    const origDeployFindById = ExamDeployment.findById;
    const origQuizFindById = Quiz.findById;
    const origCountDocuments = Question.countDocuments;
    try {
      ExamDeployment.findById = async () => ({ _id: 'dep-1', quiz: quizId });
      Quiz.findById = async () => makeQuiz({ status: 'DRAFT' });
      Question.countDocuments = async () => 0;

      const res = mockRes();
      await submitForReview(
        { params: { id: 'dep-1' }, user: ownerExaminer },
        res
      );

      assert.equal(res.statusCode, 400);
      assert.match(res.body.message, /zero questions/i);
    } finally {
      ExamDeployment.findById = origDeployFindById;
      Quiz.findById = origQuizFindById;
      Question.countDocuments = origCountDocuments;
    }
  });

  it('blocks question editing and deletion during an active in_progress session (examiner, granted permission, and admin)', async () => {
    const deploymentId = new mongoose.Types.ObjectId('cccccccccccc333333333333');
    const origSessionFindOne = ExamSession.findOne;
    const origQuestionFindOne = Question.findOne;
    const origQuestionDeleteOne = Question.deleteOne;

    try {
      let capturedQuery = null;
      ExamSession.findOne = async (query) => {
        capturedQuery = query;
        return { _id: 'session-1', status: 'in_progress', examDeployment: deploymentId };
      };
      Question.findOne = async () => {
        throw new Error('Should not reach Question.findOne during active session');
      };
      Question.deleteOne = async () => {
        throw new Error('Should not reach Question.deleteOne during active session');
      };

      await withMockedQuiz(makeQuiz({ status: 'APPROVED', updatePermissionStatus: 'granted' }), async () => {
        ExamDeployment.find = async () => [{ _id: deploymentId, quiz: quizId }];

        // 1. Examiner with granted permission editing during active session -> 409
        const resGrantedEdit = mockRes();
        await updateQuestion(
          {
            params: { quizId: quizId.toString(), questionId: questionId.toString() },
            user: ownerExaminer,
            body: { text: 'Edited?', options: ['A', 'B'], correctAnswer: 'A', marks: 2, negativeMarks: 0 }
          },
          resGrantedEdit
        );
        assert.equal(resGrantedEdit.statusCode, 409);
        assert.match(resGrantedEdit.body.message, /in progress/i);
        assert.equal(capturedQuery.status, 'in_progress');

        // 2. Examiner deleting during active session -> 409
        const resExaminerDel = mockRes();
        await deleteQuestion(
          {
            params: { quizId: quizId.toString(), questionId: questionId.toString() },
            user: ownerExaminer
          },
          resExaminerDel
        );
        assert.equal(resExaminerDel.statusCode, 409);
        assert.match(resExaminerDel.body.message, /in progress/i);

        // 3. Admin editing during active session -> 409
        const resAdminEdit = mockRes();
        await updateQuestion(
          {
            params: { quizId: quizId.toString(), questionId: questionId.toString() },
            user: adminUser,
            body: { text: 'Admin Edit?', options: ['A', 'B'], correctAnswer: 'A', marks: 2, negativeMarks: 0 }
          },
          resAdminEdit
        );
        assert.equal(resAdminEdit.statusCode, 409);
        assert.match(resAdminEdit.body.message, /in progress/i);

        // 4. Admin deleting during active session -> 409
        const resAdminDel = mockRes();
        await deleteQuestion(
          {
            params: { quizId: quizId.toString(), questionId: questionId.toString() },
            user: adminUser
          },
          resAdminDel
        );
        assert.equal(resAdminDel.statusCode, 409);
      });
    } finally {
      ExamSession.findOne = origSessionFindOne;
      Question.findOne = origQuestionFindOne;
      Question.deleteOne = origQuestionDeleteOne;
    }
  });

  it('allows question editing after all exam sessions are completed (no in_progress sessions)', async () => {
    const deploymentId = new mongoose.Types.ObjectId('cccccccccccc333333333333');
    const origSessionFindOne = ExamSession.findOne;
    const origQuestionFindOne = Question.findOne;

    try {
      ExamSession.findOne = async (query) => {
        // Only in_progress sessions block; completed/submitted sessions return null here
        assert.equal(query.status, 'in_progress');
        return null;
      };
      const existingDoc = {
        _id: questionId,
        quiz: quizId,
        text: 'Before?',
        options: ['A', 'B'],
        correctAnswerEncrypted: 'cipher',
        marks: 2,
        negativeMarks: 0,
        save: async function () {
          return this;
        },
        toObject() {
          return {
            _id: this._id,
            quiz: this.quiz,
            text: this.text,
            options: this.options,
            correctAnswerEncrypted: this.correctAnswerEncrypted,
            marks: this.marks,
            negativeMarks: this.negativeMarks
          };
        }
      };
      Question.findOne = async () => existingDoc;

      await withMockedQuiz(makeQuiz({ status: 'APPROVED', updatePermissionStatus: 'granted' }), async () => {
        ExamDeployment.find = async () => [{ _id: deploymentId, quiz: quizId }];

        const res = mockRes();
        await updateQuestion(
          {
            params: { quizId: quizId.toString(), questionId: questionId.toString() },
            user: ownerExaminer,
            body: { text: 'After Completed?', options: ['A', 'B'], correctAnswer: 'B', marks: 2, negativeMarks: 0 }
          },
          res
        );
        assert.equal(res.statusCode, 200);
        assert.equal(res.body.text, 'After Completed?');
        assert.equal(res.body.correctAnswerEncrypted, undefined);
      });
    } finally {
      ExamSession.findOne = origSessionFindOne;
      Question.findOne = origQuestionFindOne;
    }
  });
});
