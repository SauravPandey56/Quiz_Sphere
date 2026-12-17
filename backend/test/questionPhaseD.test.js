import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

process.env.ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import Quiz from '../src/modules/quizzes/quiz.model.js';
import ExamDeployment from '../src/modules/quizzes/examDeployment.model.js';
import ExamSession from '../src/modules/exam-sessions/examSession.model.js';
import Question from '../src/modules/questions/question.model.js';
import questionRoutes from '../src/modules/questions/question.routes.js';
import {
  duplicateQuestion,
  reorderQuestions,
  bulkCreateQuestions,
  getQuestionsForQuiz
} from '../src/modules/questions/question.controller.js';
import {
  compareQuestionOrder,
  sortQuestionsForDisplay,
  MAX_BULK_QUESTIONS
} from '../src/modules/questions/question.service.js';
import { encrypt, decrypt } from '../src/shared/utils/encryption.js';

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

const oid = (hex) => new mongoose.Types.ObjectId(hex);
const quizId = oid('aaaaaaaaaaaa111111111111');
const ownerExaminer = { _id: oid('222222222222222222222222'), role: 'examiner' };
const otherExaminer = { _id: oid('333333333333333333333333'), role: 'examiner' };
const adminUser = { _id: oid('111111111111111111111111'), role: 'admin' };
const deploymentId = oid('cccccccccccc333333333333');

const makeQuiz = (overrides = {}) => ({
  _id: quizId,
  examiner: ownerExaminer._id,
  status: 'DRAFT',
  updatePermissionStatus: 'none',
  markDistributionType: 'individual',
  totalMarks: 10,
  ...overrides
});

const makeQuestion = (hex, text, extra = {}) => ({
  _id: oid(hex),
  quiz: quizId,
  text,
  options: ['Alpha', 'Beta', 'Gamma'],
  correctAnswerEncrypted: encrypt('Beta'),
  marks: 2,
  negativeMarks: 0.5,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  ...extra
});

// Shared mock state, reset for every test.
let state;
const originals = {};
const stub = (model, name, impl) => {
  const key = `${model.modelName}.${name}`;
  if (!(key in originals)) originals[key] = [model, name, model[name]];
  model[name] = impl;
};

beforeEach(() => {
  state = {
    quiz: makeQuiz(),
    questions: [],
    activeSession: null,
    bulkWrites: [],
    created: [],
    inserted: null,
    calls: { create: 0, insertMany: 0, bulkWrite: 0 }
  };
  // Supports both awaited findById() and findById().populate() call shapes.
  stub(Quiz, 'findById', (id) => {
    const value = id.toString() === quizId.toString() ? state.quiz : null;
    const promise = Promise.resolve(value);
    promise.populate = async () => value;
    return promise;
  });
  stub(ExamDeployment, 'findById', async () => null);
  stub(ExamDeployment, 'find', async () => [{ _id: deploymentId, quiz: quizId }]);
  stub(ExamSession, 'findOne', async () => state.activeSession);
  stub(Question, 'find', async () => state.questions.map((q) => ({ ...q })));
  stub(Question, 'bulkWrite', async (ops) => {
    state.calls.bulkWrite += 1;
    state.bulkWrites.push(...ops);
    for (const op of ops) {
      const q = state.questions.find((x) => x._id.toString() === op.updateOne.filter._id.toString());
      if (q) Object.assign(q, op.updateOne.update.$set);
    }
    return { ok: 1 };
  });
  stub(Question, 'create', async (doc) => {
    state.calls.create += 1;
    const _id = new mongoose.Types.ObjectId();
    const full = { _id, createdAt: new Date(), ...doc };
    state.created.push(full);
    state.questions.push(full);
    return { ...full, toObject: () => ({ ...full }) };
  });
  stub(Question, 'insertMany', async (docs) => {
    state.calls.insertMany += 1;
    state.inserted = docs;
    return docs.map((d) => {
      const full = { _id: new mongoose.Types.ObjectId(), ...d };
      return { ...full, toObject: () => ({ ...full }) };
    });
  });
});

afterEach(() => {
  for (const [model, name, fn] of Object.values(originals)) model[name] = fn;
  for (const key of Object.keys(originals)) delete originals[key];
});

const call = async (handler, { user = ownerExaminer, params = {}, body } = {}) => {
  const res = mockRes();
  await handler({ params: { quizId: quizId.toString(), ...params }, user, body }, res);
  return res;
};

describe('Phase D routes', () => {
  it('registers reorder, bulk and duplicate routes with protect + authorize', () => {
    const find = (path, method) =>
      questionRoutes.stack.find((l) => l.route?.path === path && l.route.methods[method]);
    for (const [path, method] of [
      ['/reorder', 'put'],
      ['/bulk', 'post'],
      ['/:questionId/duplicate', 'post']
    ]) {
      const layer = find(path, method);
      assert.ok(layer, `${method.toUpperCase()} ${path} must exist`);
      const handlers = layer.route.stack.filter((s) => s.method === method);
      assert.equal(handlers.length, 3, `${path} must have protect, authorize and the handler`);
      assert.equal(handlers[0].name, 'protect');
    }
  });

  it('registers /reorder before /:questionId so it is not captured as an id', () => {
    const paths = questionRoutes.stack.map((l) => l.route?.path);
    assert.ok(paths.indexOf('/reorder') < paths.indexOf('/:questionId'));
  });
});

describe('Question display order', () => {
  it('sorts ordered questions first, then unordered by createdAt then _id', () => {
    const t1 = new Date('2026-01-01');
    const t2 = new Date('2026-01-02');
    const list = [
      { _id: 'c', createdAt: t2 },
      { _id: 'b', createdAt: t1 },
      { _id: 'x', order: 1, createdAt: t2 },
      { _id: 'y', order: 0, createdAt: t2 },
      { _id: 'a', createdAt: t1 }
    ];
    assert.deepEqual(sortQuestionsForDisplay(list).map((q) => q._id), ['y', 'x', 'a', 'b', 'c']);
    assert.equal(compareQuestionOrder({ _id: 'a', order: 0 }, { _id: 'a', order: 0 }), 0);
  });

  it('keeps legacy questions (no order field) in creation order', () => {
    const list = [
      { _id: '2', createdAt: new Date('2026-02-01') },
      { _id: '1', createdAt: new Date('2026-01-01') }
    ];
    assert.deepEqual(sortQuestionsForDisplay(list).map((q) => q._id), ['1', '2']);
  });

  it('returns questions to the examiner and to candidates in saved order', async () => {
    state.questions = [
      makeQuestion('000000000000000000000001', 'First created', { order: 2 }),
      makeQuestion('000000000000000000000002', 'Second created', { order: 0 }),
      makeQuestion('000000000000000000000003', 'Third created', { order: 1 })
    ];
    // Examiner listing (Question.find awaited directly)
    const examinerRes = await call(getQuestionsForQuiz);
    assert.equal(examinerRes.statusCode, 200);
    assert.deepEqual(examinerRes.body.map((q) => q.text), ['Second created', 'Third created', 'First created']);

    // Candidate listing goes through .select('-correctAnswerEncrypted')
    // Candidates only get questions for an approved quiz.
    state.quiz.status = 'APPROVED';
    const courseId = oid('dddddddddddd444444444444');
    const liveDeployment = {
      _id: deploymentId,
      quiz: { ...state.quiz, isActive: true, course: { _id: courseId } },
      startTime: new Date(Date.now() - 60_000),
      duration: 60,
      isPaused: false,
      eligibleCandidates: [],
      targetAudience: 'all'
    };
    const candidate = { _id: oid('444444444444444444444444'), role: 'candidate', course: courseId };
    stub(Quiz, 'findById', () => ({ populate: async () => state.quiz }));
    stub(ExamDeployment, 'find', () => ({ populate: async () => [liveDeployment] }));
    stub(ExamSession, 'findOne', async () => ({ examDeployment: deploymentId, status: 'in_progress' }));
    let projection = null;
    stub(Question, 'find', () => ({
      select: async (proj) => {
        projection = proj;
        return state.questions.map(({ correctAnswerEncrypted, ...rest }) => rest);
      }
    }));
    const candidateRes = await call(getQuestionsForQuiz, { user: candidate });
    assert.equal(candidateRes.statusCode, 200, candidateRes.body?.message);
    assert.equal(projection, '-correctAnswerEncrypted');
    assert.deepEqual(candidateRes.body.map((q) => q.text), ['Second created', 'Third created', 'First created']);
    assert.ok(candidateRes.body.every((q) => q.correctAnswerEncrypted === undefined));
  });
});

describe('Duplicate question', () => {
  const seed = () => {
    state.questions = [
      makeQuestion('000000000000000000000001', 'Q1'),
      makeQuestion('000000000000000000000002', 'Q2', { createdAt: new Date('2026-01-02') }),
      makeQuestion('000000000000000000000003', 'Q3', { createdAt: new Date('2026-01-03') })
    ];
  };

  it('copies content, marks and the saved correct answer under a new id, right after the original', async () => {
    seed();
    const res = await call(duplicateQuestion, { params: { questionId: '000000000000000000000002' } });
    assert.equal(res.statusCode, 201);
    assert.equal(state.calls.create, 1);

    const copy = state.created[0];
    assert.notEqual(copy._id.toString(), '000000000000000000000002');
    assert.equal(copy.text, 'Q2');
    assert.deepEqual(copy.options, ['Alpha', 'Beta', 'Gamma']);
    assert.equal(copy.marks, 2);
    assert.equal(copy.negativeMarks, 0.5);
    assert.equal(decrypt(copy.correctAnswerEncrypted), 'Beta');
    assert.equal(copy.order, 2);

    // Response never carries the ciphertext, and names its source.
    assert.equal(res.body.correctAnswerEncrypted, undefined);
    assert.equal(res.body.duplicatedFrom, '000000000000000000000002');

    // Resulting display order: Q1, Q2, copy, Q3
    const ordered = sortQuestionsForDisplay(state.questions);
    assert.deepEqual(ordered.map((q) => q.text), ['Q1', 'Q2', 'Q2', 'Q3']);
    assert.equal(ordered[2]._id.toString(), copy._id.toString());
  });

  it('does not share the options array with the original', async () => {
    seed();
    await call(duplicateQuestion, { params: { questionId: '000000000000000000000001' } });
    const original = state.questions.find((q) => q._id.toString() === '000000000000000000000001');
    state.created[0].options.push('Delta');
    assert.equal(original.options.length, 3);
  });

  it('returns 404 for an unknown or malformed question id and creates nothing', async () => {
    seed();
    const missing = await call(duplicateQuestion, { params: { questionId: '0000000000000000000000ff' } });
    assert.equal(missing.statusCode, 404);
    const malformed = await call(duplicateQuestion, { params: { questionId: 'nope' } });
    assert.equal(malformed.statusCode, 404);
    assert.equal(state.calls.create, 0);
  });

  it('rejects other examiners (403), locked quizzes (403) and active sessions (409)', async () => {
    seed();
    const params = { questionId: '000000000000000000000001' };
    const other = await call(duplicateQuestion, { user: otherExaminer, params });
    assert.equal(other.statusCode, 403);

    state.quiz = makeQuiz({ status: 'REVIEW' });
    const locked = await call(duplicateQuestion, { params });
    assert.equal(locked.statusCode, 403);
    assert.match(locked.body.message, /locked/);

    state.quiz = makeQuiz({ status: 'APPROVED', updatePermissionStatus: 'granted' });
    state.activeSession = { _id: 's1', status: 'in_progress' };
    const active = await call(duplicateQuestion, { params });
    assert.equal(active.statusCode, 409);
    const adminActive = await call(duplicateQuestion, { user: adminUser, params });
    assert.equal(adminActive.statusCode, 409);

    assert.equal(state.calls.create, 0);
    assert.equal(state.calls.bulkWrite, 0);
  });
});

describe('Reorder questions', () => {
  const ids = ['000000000000000000000001', '000000000000000000000002', '000000000000000000000003'];
  const seed = () => {
    state.questions = ids.map((id, i) => makeQuestion(id, `Q${i + 1}`, { createdAt: new Date(2026, 0, i + 1) }));
  };

  it('persists the new order and the list comes back in that order', async () => {
    seed();
    const res = await call(reorderQuestions, { body: { questionIds: [ids[2], ids[0], ids[1]] } });
    assert.equal(res.statusCode, 200);
    assert.equal(state.calls.bulkWrite, 1);
    const listed = await call(getQuestionsForQuiz);
    assert.deepEqual(listed.body.map((q) => q.text), ['Q3', 'Q1', 'Q2']);
  });

  it('only writes questions whose position changed', async () => {
    seed();
    state.questions.forEach((q, i) => (q.order = i));
    await call(reorderQuestions, { body: { questionIds: [ids[0], ids[2], ids[1]] } });
    assert.equal(state.bulkWrites.length, 2);
    const noop = await call(reorderQuestions, { body: { questionIds: [ids[0], ids[2], ids[1]] } });
    assert.equal(noop.statusCode, 200);
    assert.equal(state.calls.bulkWrite, 1, 'an unchanged order must not write');
  });

  it('rejects malformed payloads (400)', async () => {
    seed();
    for (const body of [undefined, {}, { questionIds: [] }, { questionIds: 'x' }, { questionIds: ['bad'] }, { questionIds: [ids[0], ids[0], ids[1]] }]) {
      const res = await call(reorderQuestions, { body });
      assert.equal(res.statusCode, 400, `expected 400 for ${JSON.stringify(body)}`);
    }
    assert.equal(state.calls.bulkWrite, 0);
  });

  it('rejects a stale list that is missing or adds questions (409)', async () => {
    seed();
    const missing = await call(reorderQuestions, { body: { questionIds: [ids[0], ids[1]] } });
    assert.equal(missing.statusCode, 409);
    const foreign = await call(reorderQuestions, { body: { questionIds: [ids[0], ids[1], '0000000000000000000000ff'] } });
    assert.equal(foreign.statusCode, 409);
    assert.equal(state.calls.bulkWrite, 0);
  });

  it('rejects other examiners, locked quizzes and active sessions', async () => {
    seed();
    const body = { questionIds: [ids[1], ids[0], ids[2]] };
    assert.equal((await call(reorderQuestions, { user: otherExaminer, body })).statusCode, 403);
    state.quiz = makeQuiz({ status: 'APPROVED' });
    assert.equal((await call(reorderQuestions, { body })).statusCode, 403);
    state.quiz = makeQuiz();
    state.activeSession = { _id: 's1', status: 'in_progress' };
    assert.equal((await call(reorderQuestions, { body })).statusCode, 409);
    assert.equal(state.calls.bulkWrite, 0);
  });

  it('lets an admin reorder an approved quiz when no session is active', async () => {
    seed();
    state.quiz = makeQuiz({ status: 'APPROVED' });
    const res = await call(reorderQuestions, { user: adminUser, body: { questionIds: [ids[1], ids[0], ids[2]] } });
    assert.equal(res.statusCode, 200);
  });
});

describe('Bulk create questions', () => {
  const valid = (text, extra = {}) => ({
    text,
    options: ['Red', 'Green', 'Blue'],
    correctAnswer: 'Green',
    marks: 2,
    negativeMarks: 0.5,
    ...extra
  });

  it('creates every valid question with encrypted answers and no ciphertext in the response', async () => {
    const res = await call(bulkCreateQuestions, { body: { questions: [valid('One'), valid('Two', { correctAnswer: 'Blue' })] } });
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.count, 2);
    assert.equal(state.calls.insertMany, 1);
    assert.deepEqual(state.inserted.map((d) => d.text), ['One', 'Two']);
    assert.equal(decrypt(state.inserted[0].correctAnswerEncrypted), 'Green');
    assert.equal(decrypt(state.inserted[1].correctAnswerEncrypted), 'Blue');
    assert.ok(res.body.questions.every((q) => q.correctAnswerEncrypted === undefined));
  });

  it('applies single-question validation to every entry and imports nothing if any fails', async () => {
    const questions = [
      valid('Fine'),
      valid('', {}),
      valid('Too many', { options: ['1', '2', '3', '4', '5', '6', '7'], correctAnswer: '1' }),
      valid('x'.repeat(2001)),
      valid('Long option', { options: ['ok', 'y'.repeat(501)], correctAnswer: 'ok' }),
      valid('Wrong answer', { correctAnswer: 'Purple' }),
      valid('Dup options', { options: ['A', 'A'], correctAnswer: 'A' }),
      valid('Bad marks', { marks: 0 }),
      valid('Neg > marks', { marks: 1, negativeMarks: 2 }),
      valid('One option', { options: ['Only'], correctAnswer: 'Only' })
    ];
    const res = await call(bulkCreateQuestions, { body: { questions } });
    assert.equal(res.statusCode, 400);
    assert.equal(state.calls.insertMany, 0);
    assert.deepEqual(res.body.errors.map((e) => e.index), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
    assert.match(res.body.errors[1].message, /At most 6 options/);
    assert.match(res.body.errors[2].message, /2000/);
    assert.match(res.body.errors[3].message, /500/);
    assert.match(res.body.message, /9 of 10/);
  });

  it('defaults marks to 1 on equal-distribution quizzes', async () => {
    state.quiz = makeQuiz({ markDistributionType: 'equal' });
    const res = await call(bulkCreateQuestions, { body: { questions: [valid('Eq', { marks: undefined, negativeMarks: undefined })] } });
    assert.equal(res.statusCode, 201);
    assert.equal(state.inserted[0].marks, 1);
    assert.equal(state.inserted[0].negativeMarks, 0);
  });

  it('rejects empty, non-array and oversized batches (400)', async () => {
    for (const body of [undefined, {}, { questions: [] }, { questions: 'x' }]) {
      assert.equal((await call(bulkCreateQuestions, { body })).statusCode, 400);
    }
    const tooMany = Array.from({ length: MAX_BULK_QUESTIONS + 1 }, (_, i) => valid(`Q${i}`));
    const res = await call(bulkCreateQuestions, { body: { questions: tooMany } });
    assert.equal(res.statusCode, 400);
    assert.equal(state.calls.insertMany, 0);
  });

  it('rejects other examiners, locked quizzes and active sessions', async () => {
    const body = { questions: [valid('One')] };
    assert.equal((await call(bulkCreateQuestions, { user: otherExaminer, body })).statusCode, 403);
    state.quiz = makeQuiz({ status: 'REVIEW' });
    assert.equal((await call(bulkCreateQuestions, { body })).statusCode, 403);
    state.quiz = makeQuiz({ status: 'REVIEW', updatePermissionStatus: 'granted' });
    state.activeSession = { _id: 's1', status: 'in_progress' };
    assert.equal((await call(bulkCreateQuestions, { body })).statusCode, 409);
    assert.equal(state.calls.insertMany, 0);
  });
});
