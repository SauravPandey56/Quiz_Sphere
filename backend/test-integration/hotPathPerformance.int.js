// Phase F §19 fixes on a real Express app + throwaway local MongoDB:
// lean user lookup in protect, the narrower autosave reads and the
// question-id cache. Behaviour must be identical to before the change.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startIntegration, models } from './helpers.js';
import { encrypt } from '../src/shared/utils/encryption.js';

let ctx;
let admin; let examiner; let course;

before(async () => {
  ctx = await startIntegration('hotpath');
  course = await ctx.createCourse('Hot Path Course');
  admin = await ctx.createUser('admin');
  examiner = await ctx.createUser('examiner');
});
after(async () => { await ctx?.stop(); });

const candidate = () => ctx.createUser('candidate', { course: course._id });
const exam = () => ctx.createExam({ examiner: examiner.user._id, course: course._id });
const answers = (ids, picks) => ids.map((id, i) => ({ questionId: id.toString(), selectedOption: picks[i] }));

const start = async (cand, ex) => {
  const res = await ctx.api.post('/api/attempts', { token: cand.token, body: { deploymentId: ex.deploymentId } });
  assert.equal(res.status, 201, `start failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body._id;
};
const save = (cand, id, seq, responses) => ctx.api.patch(`/api/attempts/${id}/save`, { token: cand.token, body: { clientSeq: seq, responses } });
const submit = (cand, id, responses) => ctx.api.post(`/api/attempts/${id}/submit`, { token: cand.token, body: { responses } });

// Fills the question-id cache for the exam, then finishes the attempt so the
// quiz has no active session (question changes are refused otherwise).
const warmCache = async (ex) => {
  const cand = await candidate();
  const id = await start(cand, ex);
  const qIds = ex.questions.map((q) => q._id);
  assert.equal((await save(cand, id, 1, answers(qIds, ['A', 'X']))).status, 200);
  assert.equal((await submit(cand, id, answers(qIds, ['A', 'X']))).status, 200);
};

test('protect: a legacy user without isActive is still active; /me keeps schema defaults', async () => {
  const cand = await candidate();
  await models.User.collection.updateOne({ _id: cand.user._id }, { $unset: { isActive: '', profileImage: '' } });
  const me = await ctx.api.get('/api/auth/me', { token: cand.token });
  assert.equal(me.status, 200);
  assert.equal(me.body.isActive, true, 'missing isActive is reported with its default');
  assert.equal(me.body.profileImage, '', 'schema defaults still applied on /me');
  assert.equal(me.body.password, undefined, 'password never returned');

  // A legacy user can still use the exam path.
  const ex = await exam();
  const id = await start(cand, ex);
  assert.equal((await save(cand, id, 1, answers(ex.questions.map((q) => q._id), ['A', 'Y']))).status, 200);
});

test('protect: a blocked user (isActive false) is still refused', async () => {
  const cand = await candidate();
  await models.User.updateOne({ _id: cand.user._id }, { isActive: false });
  assert.equal((await ctx.api.get('/api/auth/me', { token: cand.token })).status, 401);
  assert.equal((await ctx.api.get('/api/quizzes', { token: cand.token })).status, 401);
});

test('autosave: a question added after the cache was filled is accepted (fresh read on unknown id)', async () => {
  const ex = await exam();
  await warmCache(ex);

  // Added directly in the database, so no invalidation hook runs.
  const added = await models.Question.create({
    quiz: ex.quiz._id, text: 'Q3?', options: ['M', 'N'], correctAnswerEncrypted: encrypt('N'), marks: 1, negativeMarks: 0, order: 2,
  });
  const cand = await candidate();
  const id = await start(cand, ex);
  const qIds = [...ex.questions.map((q) => q._id), added._id];
  const res = await save(cand, id, 1, answers(qIds, ['A', 'Y', 'N']));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const stored = await models.ExamSession.findById(id).lean();
  assert.deepEqual(stored.responses.map((r) => r.question.toString()).sort(), qIds.map(String).sort());
});

test('autosave: deleting a question through the API invalidates the cache immediately', async () => {
  const ex = await exam();
  await warmCache(ex);
  const [kept, removed] = ex.questions;
  const del = await ctx.api.delete(`/api/quizzes/${ex.quizId}/questions/${removed._id}`, { token: admin.token });
  assert.equal(del.status, 200, JSON.stringify(del.body));

  const cand = await candidate();
  const id = await start(cand, ex);
  const res = await save(cand, id, 1, answers([kept._id, removed._id], ['A', 'Y']));
  assert.equal(res.status, 400, 'a deleted question id must be rejected');
  assert.match(res.body.message, /invalid question ID/);
  assert.equal((await save(cand, id, 2, answers([kept._id], ['A']))).status, 200);
});

test('autosave: still rejects ids from another quiz, and other candidates\' attempts', async () => {
  const ex = await exam();
  const other = await exam();
  const cand = await candidate();
  const id = await start(cand, ex);
  const foreign = answers([other.questions[0]._id], ['A']);
  assert.equal((await save(cand, id, 1, foreign)).status, 400);

  const intruder = await candidate();
  assert.equal((await save(intruder, id, 2, answers([ex.questions[0]._id], ['A']))).status, 403);
});

test('autosave: un-approval, a closed window and a submitted attempt are seen immediately (not cached)', async () => {
  const ex = await exam();
  const cand = await candidate();
  const id = await start(cand, ex);
  const picks = answers(ex.questions.map((q) => q._id), ['A', 'Y']);
  assert.equal((await save(cand, id, 1, picks)).status, 200);

  await models.Quiz.updateOne({ _id: ex.quiz._id }, { status: 'REVIEW' });
  assert.equal((await save(cand, id, 2, picks)).status, 403, 'un-approved quiz refused at once');
  await models.Quiz.updateOne({ _id: ex.quiz._id }, { status: 'APPROVED' });
  assert.equal((await save(cand, id, 3, picks)).status, 200);

  await models.ExamDeployment.updateOne({ _id: ex.deployment._id }, { endTime: new Date(Date.now() - 60 * 1000) });
  assert.equal((await save(cand, id, 4, picks)).status, 400, 'closed window refused at once');
  await models.ExamDeployment.updateOne({ _id: ex.deployment._id }, { endTime: new Date(Date.now() + 60 * 60 * 1000) });

  assert.equal((await submit(cand, id, picks)).status, 200);
  assert.equal((await save(cand, id, 5, picks)).status, 400, 'submitted attempt refused');
  const stored = await models.ExamSession.findById(id).lean();
  assert.equal(stored.autoSaveSeq, 3, 'refused saves did not write');
});
