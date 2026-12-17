// Phase E production-readiness fixes:
//   E-07  candidate academic details are admin-managed, with an audit trail;
//   F-1   legacy quizzes with a missing/invalid status (runtime + migration);
//   F-3   sessions on unapproved quizzes are blocked and excluded from rankings;
//   F-4   scheduled sweep that finalizes expired / unapproved sessions.
// Real Express app + throwaway local MongoDB (see helpers.js).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { startIntegration, models, FAKE_ID } from './helpers.js';
import AuditLog from '../src/modules/audit/auditLog.model.js';
import { migrateLegacyQuizStatuses } from '../src/modules/quizzes/legacyStatusMigration.js';
import { sweepStaleSessions } from '../src/modules/exam-sessions/session.service.js';
import { SUBMISSION_GRACE_MS } from '../src/modules/exam-sessions/examDeadline.js';

const run = promisify(execFile);
const BACKEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIN = 60 * 1000;

let ctx;
let admin; let examiner; let course; let dbUri;

before(async () => {
  ctx = await startIntegration('ready');
  dbUri = `${(process.env.TEST_MONGO_BASE_URI || 'mongodb://127.0.0.1:27017').replace(/\/$/, '')}/${mongoose.connection.name}`;
  course = await ctx.createCourse('Ready Course');
  admin = await ctx.createUser('admin');
  examiner = await ctx.createUser('examiner');
});
after(async () => { await ctx?.stop(); });

const candidate = (overrides = {}) => ctx.createUser('candidate', { course: course._id, ...overrides });
const answersFor = (exam, picks) => exam.questions.map((q, i) => ({ questionId: q._id.toString(), selectedOption: picks[i] }));
const markedQuestions = [
  { text: 'Q1?', options: ['A', 'B', 'C'], correctAnswer: 'A', marks: 4, negativeMarks: 1 },
  { text: 'Q2?', options: ['X', 'Y'], correctAnswer: 'Y', marks: 6, negativeMarks: 2 },
];
const markedExam = (extra = {}) => ctx.createExam({
  examiner: examiner.user._id, course: course._id, markDistributionType: 'individual', totalMarks: 10, questions: markedQuestions, ...extra,
});
const startAttempt = async (cand, exam) => {
  const res = await ctx.api.post('/api/attempts', { token: cand.token, body: { deploymentId: exam.deploymentId } });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body._id;
};
// Simulates a session created before the E-02 fix (on a non-approved quiz),
// with a saved snapshot, directly in the throwaway DB.
const legacySession = async (cand, exam, picks, { startedMinAgo = 1, status = 'in_progress' } = {}) => models.ExamSession.create({
  candidate: cand.user._id,
  examDeployment: exam.deploymentId,
  status,
  startTime: new Date(Date.now() - startedMinAgo * MIN),
  responses: answersFor(exam, picks).map((r) => ({ question: r.questionId, selectedOption: r.selectedOption })),
  autoSaveSeq: 1,
});
const expire = (attemptId, durationMin = 60, msAgo = 10 * MIN) => models.ExamSession.updateOne(
  { _id: attemptId }, { startTime: new Date(Date.now() - durationMin * MIN - msAgo) },
);

// ============================================================ E-07

test('E-07: a candidate cannot change campus, branch, semester or section through the profile API', async () => {
  const cand = await candidate({ universityCampus: 'Main', branch: 'ECE', semester: 3, section: 'A' });
  const attempts = [{ branch: 'CSE' }, { section: 'B' }, { semester: 4 }, { universityCampus: 'North' }, { branch: '' }, { semester: null }];
  for (const body of attempts) {
    const res = await ctx.api.put('/api/users/profile', { token: cand.token, body: { name: 'Renamed', ...body } });
    assert.equal(res.status, 403, `${JSON.stringify(body)} → ${res.status}`);
    assert.match(res.body.message, /administrator/);
  }
  const stored = await models.User.findById(cand.user._id);
  assert.deepEqual([stored.universityCampus, stored.branch, stored.semester, stored.section, stored.name], ['Main', 'ECE', 3, 'A', cand.user.name]);
});

test('E-07: the normal profile workflow still works (other fields, and re-sending unchanged academic values)', async () => {
  const cand = await candidate({ branch: 'ECE', semester: 3, section: 'A' });
  const res = await ctx.api.put('/api/users/profile', {
    token: cand.token,
    body: { name: 'New Name', contactNumber: '12345', address: 'Somewhere', branch: ' ECE ', semester: '3', section: 'A' },
  });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.name, 'New Name');
  assert.equal(res.body.branch, 'ECE');
  const stored = await models.User.findById(cand.user._id);
  assert.equal(stored.contactNumber, '12345');
});

test('E-07: the self-edit exploit no longer grants another branch\'s exam (security regression)', async () => {
  const exam = await ctx.createExam({ examiner: examiner.user._id, course: course._id, deployment: { branch: 'CSE' } });
  const cand = await candidate({ branch: 'ECE' });
  assert.equal((await ctx.api.put('/api/users/profile', { token: cand.token, body: { branch: 'CSE' } })).status, 403);
  assert.equal((await ctx.api.post('/api/attempts', { token: cand.token, body: { deploymentId: exam.deploymentId } })).status, 403);
  const list = await ctx.api.get('/api/quizzes?limit=100', { token: cand.token });
  assert.ok(!list.body.quizzes.some((q) => q.deploymentId === exam.deploymentId));
});

test('E-07: registration still records academic details; examiners keep editing their own', async () => {
  const email = `reg.${ctx.uniq()}@phase-e.test`;
  const reg = await ctx.api.post('/api/auth/register', {
    body: { name: 'Reg Cand', email, password: 'Phase-E-Pass1!', role: 'candidate', course: course._id.toString(), universityCampus: 'Main', branch: 'ME', semester: 2, section: 'C' },
  });
  assert.equal(reg.status, 201, JSON.stringify(reg.body));
  const stored = await models.User.findOne({ email });
  assert.deepEqual([stored.universityCampus, stored.branch, stored.semester, stored.section], ['Main', 'ME', 2, 'C']);

  const ex = await ctx.createUser('examiner', { branch: 'CSE' });
  const res = await ctx.api.put('/api/users/profile', { token: ex.token, body: { branch: 'ECE' } });
  assert.equal(res.status, 200);
  assert.equal((await models.User.findById(ex.user._id)).branch, 'ECE');
});

test('E-07: an admin correction updates the candidate, writes an audit entry and shows in the history', async () => {
  const exam = await ctx.createExam({ examiner: examiner.user._id, course: course._id, deployment: { branch: 'CSE', section: 'B' } });
  const cand = await candidate({ universityCampus: 'Main', branch: 'ECE', semester: 3, section: 'A' });
  const res = await ctx.api.put(`/api/users/${cand.id}/academic-details`, {
    token: admin.token,
    body: { branch: 'CSE', section: 'B', semester: 3, universityCampus: 'Main', reason: 'Transferred by registrar (ref 42)' },
  });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.deepEqual(res.body.changes, [{ field: 'branch', from: 'ECE', to: 'CSE' }, { field: 'section', from: 'A', to: 'B' }]);
  const stored = await models.User.findById(cand.user._id);
  assert.deepEqual([stored.branch, stored.section, stored.semester], ['CSE', 'B', 3]);

  const audit = await AuditLog.find({ targetId: cand.user._id });
  assert.equal(audit.length, 1);
  assert.equal(audit[0].action, 'user.academic_details.corrected');
  assert.equal(String(audit[0].actor), String(admin.user._id));
  assert.equal(audit[0].actorRole, 'admin');
  assert.equal(audit[0].reason, 'Transferred by registrar (ref 42)');

  const history = await ctx.api.get(`/api/users/${cand.id}/academic-details/history`, { token: admin.token });
  assert.equal(history.status, 200);
  assert.equal(history.body.length, 1);
  assert.equal(history.body[0].actor.name, admin.user.name);
  assert.deepEqual(history.body[0].changes.map((c) => c.field), ['branch', 'section']);

  // Eligibility follows the corrected values immediately (no re-login).
  assert.equal((await ctx.api.post('/api/attempts', { token: cand.token, body: { deploymentId: exam.deploymentId } })).status, 201);
});

test('E-07: an admin can clear a field; the change is audited', async () => {
  const cand = await candidate({ section: 'A' });
  const res = await ctx.api.put(`/api/users/${cand.id}/academic-details`, { token: admin.token, body: { section: '', reason: 'Section no longer used' } });
  assert.equal(res.status, 200);
  assert.equal((await models.User.findById(cand.user._id)).section, undefined);
  assert.deepEqual(res.body.changes, [{ field: 'section', from: 'A', to: null }]);
});

test('E-07: correction input is validated (reason, values, target, no-op)', async () => {
  const cand = await candidate({ branch: 'ECE', semester: 3 });
  const put = (body, id = cand.id) => ctx.api.put(`/api/users/${id}/academic-details`, { token: admin.token, body });
  const cases = [
    [{ branch: 'CSE' }, 400, /reason/],
    [{ branch: 'CSE', reason: 'x' }, 400, /reason/],
    [{ reason: 'Valid reason' }, 400, /at least one/],
    [{ semester: 9, reason: 'Valid reason' }, 400, /Semester/],
    [{ semester: 2.5, reason: 'Valid reason' }, 400, /Semester/],
    [{ semester: true, reason: 'Valid reason' }, 400, /Semester/],
    [{ branch: { $ne: null }, reason: 'Valid reason' }, 400, /text/],
    [{ branch: 'x'.repeat(101), reason: 'Valid reason' }, 400, /100/],
    [{ branch: 'ECE', semester: 3, reason: 'Valid reason' }, 400, /No changes/],
    [{ branch: 'CSE', reason: 'r'.repeat(501) }, 400, /reason/],
  ];
  for (const [body, status, message] of cases) {
    const res = await put(body);
    assert.equal(res.status, status, `${JSON.stringify(body).slice(0, 60)} → ${res.status}`);
    assert.match(res.body.message, message);
  }
  const ex = await ctx.createUser('examiner');
  assert.equal((await put({ branch: 'CSE', reason: 'Valid reason' }, ex.id)).status, 400);
  assert.equal((await put({ branch: 'CSE', reason: 'Valid reason' }, FAKE_ID)).status, 404);
  assert.equal((await put({ branch: 'CSE', reason: 'Valid reason' }, 'not-an-id')).status, 404);
  assert.equal((await models.User.findById(cand.user._id)).branch, 'ECE');
  assert.equal(await AuditLog.countDocuments({ targetId: cand.user._id }), 0);
});

test('E-07: only admins can correct or read the history (candidate, examiner, anonymous refused)', async () => {
  const cand = await candidate({ branch: 'ECE' });
  const body = { branch: 'CSE', reason: 'Valid reason' };
  for (const actor of [cand, examiner, await candidate()]) {
    assert.equal((await ctx.api.put(`/api/users/${cand.id}/academic-details`, { token: actor.token, body })).status, 403);
    assert.equal((await ctx.api.get(`/api/users/${cand.id}/academic-details/history`, { token: actor.token })).status, 403);
  }
  assert.equal((await ctx.api.put(`/api/users/${cand.id}/academic-details`, { body })).status, 401);
  assert.equal((await models.User.findById(cand.user._id)).branch, 'ECE');
});

test('E-07: no correction while the candidate has an exam in progress', async () => {
  const exam = await markedExam();
  const cand = await candidate();
  const id = await startAttempt(cand, exam);
  const res = await ctx.api.put(`/api/users/${cand.id}/academic-details`, { token: admin.token, body: { branch: 'CSE', reason: 'Valid reason' } });
  assert.equal(res.status, 409);
  await ctx.api.post(`/api/attempts/${id}/submit`, { token: cand.token, body: { responses: [] } });
  assert.equal((await ctx.api.put(`/api/users/${cand.id}/academic-details`, { token: admin.token, body: { branch: 'CSE', reason: 'Valid reason' } })).status, 200);
});

// ============================================================ F-1 legacy status

const insertLegacyQuiz = async (status) => {
  const exam = await markedExam({ status: 'DRAFT' });
  const update = status === undefined ? { $unset: { status: '' } } : { $set: { status } };
  await models.Quiz.collection.updateOne({ _id: new mongoose.Types.ObjectId(exam.quizId) }, update);
  return exam;
};

test('F-1: a quiz with no status is hidden from candidates and shown to its examiner as DRAFT with the review path open', async () => {
  const exam = await insertLegacyQuiz(undefined);
  const cand = await candidate();
  const list = await ctx.api.get('/api/quizzes?limit=200', { token: cand.token });
  assert.ok(!list.body.quizzes.some((q) => q.deploymentId === exam.deploymentId));
  assert.equal((await ctx.api.post('/api/attempts', { token: cand.token, body: { deploymentId: exam.deploymentId } })).status, 403);

  const mine = await ctx.api.get(`/api/quizzes/${exam.deploymentId}`, { token: examiner.token });
  assert.equal(mine.body.status, 'DRAFT');
  assert.equal(mine.body.state, 'DRAFT', 'a status-less quiz must not be displayed as live');

  const review = await ctx.api.put(`/api/quizzes/${exam.deploymentId}/submit-review`, { token: examiner.token });
  assert.equal(review.status, 200, JSON.stringify(review.body));
  assert.equal((await models.Quiz.collection.findOne({ _id: new mongoose.Types.ObjectId(exam.quizId) })).status, 'REVIEW');
});

test('F-1: a quiz with an unknown status string is treated as DRAFT and can be submitted for review', async () => {
  const exam = await insertLegacyQuiz('PUBLISHED');
  const mine = await ctx.api.get(`/api/quizzes/${exam.deploymentId}`, { token: examiner.token });
  assert.equal(mine.body.status, 'DRAFT');
  const review = await ctx.api.put(`/api/quizzes/${exam.deploymentId}/submit-review`, { token: examiner.token });
  assert.equal(review.status, 200, JSON.stringify(review.body));
});

test('F-1: migration is a dry run by default, converts only legacy quizzes on apply, audits them and is idempotent', async () => {
  await models.Quiz.collection.updateMany({ status: { $nin: ['DRAFT', 'REVIEW', 'APPROVED'] } }, { $set: { status: 'DRAFT' } });
  const missing = await insertLegacyQuiz(undefined);
  const nulled = await insertLegacyQuiz(null);
  const bogus = await insertLegacyQuiz('LIVE');
  const approved = await markedExam({ status: 'APPROVED' });
  const review = await markedExam({ status: 'REVIEW' });
  const raw = (exam) => models.Quiz.collection.findOne({ _id: new mongoose.Types.ObjectId(exam.quizId) });

  const dry = await migrateLegacyQuizStatuses();
  assert.equal(dry.mode, 'dry-run');
  assert.equal(dry.found, 3);
  assert.equal(dry.migrated, 0);
  assert.equal((await raw(missing)).status, undefined, 'dry run must not write');
  assert.equal(await AuditLog.countDocuments({ targetType: 'Quiz' }), 0);

  const applied = await migrateLegacyQuizStatuses({ apply: true });
  assert.equal(applied.migrated, 3);
  for (const exam of [missing, nulled, bogus]) assert.equal((await raw(exam)).status, 'DRAFT');
  assert.equal((await raw(approved)).status, 'APPROVED');
  assert.equal((await raw(review)).status, 'REVIEW');
  const audits = await AuditLog.find({ targetType: 'Quiz' }).lean();
  assert.equal(audits.length, 3);
  assert.deepEqual(audits.map((a) => a.changes[0].from).sort(), ['LIVE', null, null].sort());

  const again = await migrateLegacyQuizStatuses({ apply: true });
  assert.equal(again.found, 0);
  assert.equal(again.migrated, 0);
});

test('F-1: the migration CLI defaults to a dry run and refuses to write to a non-local database without --allow-production', async () => {
  const exam = await insertLegacyQuiz(undefined);
  const { stdout } = await run(process.execPath, ['scripts/migrateLegacyQuizStatus.js', '--uri', dbUri], { cwd: BACKEND });
  assert.match(stdout, /DRY RUN/);
  assert.match(stdout, /\(local\)/);
  assert.ok(!/@/.test(stdout.split('\n')[0]), 'target line must not contain credentials');
  assert.equal((await models.Quiz.collection.findOne({ _id: new mongoose.Types.ObjectId(exam.quizId) })).status, undefined);

  await assert.rejects(
    run(process.execPath, ['scripts/migrateLegacyQuizStatus.js', '--uri', 'mongodb://user:secret@db.example.invalid:27017/prod', '--apply'], { cwd: BACKEND, timeout: 20000 }),
    (err) => /Refusing to write/.test(err.stderr) && !/secret/.test(err.stdout + err.stderr),
  );

  const { stdout: applied } = await run(process.execPath, ['scripts/migrateLegacyQuizStatus.js', '--uri', dbUri, '--apply'], { cwd: BACKEND });
  assert.match(applied, /APPLY/);
  assert.equal((await models.Quiz.collection.findOne({ _id: new mongoose.Types.ObjectId(exam.quizId) })).status, 'DRAFT');
});

// ============================================================ F-3 unapproved attempts

test('F-3: a session started on an unapproved quiz (before the fix) cannot load questions, autosave or submit', async () => {
  for (const status of ['DRAFT', 'REVIEW']) {
    const exam = await markedExam({ status });
    const cand = await candidate();
    const session = await legacySession(cand, exam, ['A', 'X']);
    const id = String(session._id);
    assert.equal((await ctx.api.get(`/api/quizzes/${exam.quizId}/questions`, { token: cand.token })).status, 403, `${status} questions`);
    assert.equal((await ctx.api.patch(`/api/attempts/${id}/save`, { token: cand.token, body: { clientSeq: 2, responses: answersFor(exam, ['A', 'Y']) } })).status, 403, `${status} autosave`);
    assert.equal((await ctx.api.post(`/api/attempts/${id}/submit`, { token: cand.token, body: { responses: answersFor(exam, ['A', 'Y']) } })).status, 403, `${status} submit`);
    const stored = await models.ExamSession.findById(id);
    assert.equal(stored.status, 'in_progress');
    assert.deepEqual(stored.responses.map((r) => r.selectedOption), ['A', 'X']);
    // Viewing the attempt is still allowed (it is the candidate's own record).
    assert.equal((await ctx.api.get(`/api/attempts/${id}`, { token: cand.token })).status, 200);
  }
});

test('F-3: leaderboard, global performance and examiner stats count only approved quizzes; history is preserved', async () => {
  const ownExaminer = await ctx.createUser('examiner');
  const approved = await ctx.createExam({ examiner: ownExaminer.user._id, course: course._id, markDistributionType: 'individual', totalMarks: 10, questions: markedQuestions });
  const unapproved = await ctx.createExam({ examiner: ownExaminer.user._id, course: course._id, status: 'REVIEW', markDistributionType: 'individual', totalMarks: 10, questions: markedQuestions });
  const good = await candidate();
  const leaked = await candidate();
  const goodId = await startAttempt(good, approved);
  await ctx.api.post(`/api/attempts/${goodId}/submit`, { token: good.token, body: { responses: answersFor(approved, ['A', 'X']) } });
  const old = await legacySession(leaked, unapproved, ['A', 'Y'], { status: 'submitted' });
  await models.ExamSession.updateOne({ _id: old._id }, { score: 10, endTime: new Date() });

  const board = await ctx.api.get('/api/attempts/leaderboard', { token: good.token });
  assert.ok(board.body.some((e) => String(e._id) === goodId));
  assert.ok(!board.body.some((e) => String(e._id) === String(old._id)), 'unapproved attempt on leaderboard');

  const perf = await ctx.api.get('/api/users/performance', { token: admin.token });
  assert.ok(perf.body.some((s) => String(s._id) === goodId));
  assert.ok(!perf.body.some((s) => String(s._id) === String(old._id)), 'unapproved attempt in global performance');

  const stats = await ctx.api.get('/api/quizzes/examiner-stats', { token: ownExaminer.token });
  assert.equal(stats.status, 200, JSON.stringify(stats.body));
  assert.equal(stats.body.totalAttempts, 1);
  assert.equal(stats.body.totalStudents, 1);

  // The historical attempt itself is preserved and still visible to its owner.
  assert.equal((await models.ExamSession.findById(old._id)).score, 10);
  const mine = await ctx.api.get('/api/attempts', { token: leaked.token });
  assert.ok(mine.body.some((a) => String(a._id) === String(old._id)));
});

// ============================================================ F-4 sweep

test('F-4: the sweep finalizes expired sessions from their saved answers and leaves running ones alone', async () => {
  const exam = await markedExam();
  const [c1, c2, c3] = [await candidate(), await candidate(), await candidate()];
  const expired = await startAttempt(c1, exam);
  const inGrace = await startAttempt(c2, exam);
  const running = await startAttempt(c3, exam);
  await ctx.api.patch(`/api/attempts/${expired}/save`, { token: c1.token, body: { clientSeq: 1, responses: answersFor(exam, ['A', 'X']) } });
  await expire(expired);
  await models.ExamSession.updateOne({ _id: inGrace }, { startTime: new Date(Date.now() - 60 * MIN - 1000) });
  await models.ExamSession.updateOne({ _id: running }, { startTime: new Date(Date.now() - 30 * MIN) });

  const summary = await sweepStaleSessions();
  assert.ok(summary.finalizedExpired >= 1);
  const e = await models.ExamSession.findById(expired);
  assert.equal(e.status, 'auto_submitted');
  assert.equal(e.score, 2); // +4 - 2 from the snapshot
  assert.ok(Math.abs(new Date(e.endTime).getTime() - (new Date(e.startTime).getTime() + 60 * MIN)) < 1000, 'endTime = deadline');
  assert.equal((await models.ExamSession.findById(inGrace)).status, 'in_progress', 'inside the 5 s grace');
  assert.ok(SUBMISSION_GRACE_MS > 1000);
  assert.equal((await models.ExamSession.findById(running)).status, 'in_progress');
});

test('F-4: paused exams are skipped; force-submitted exams are finalized; orphans are counted, not touched', async () => {
  const paused = await markedExam({ deployment: { isPaused: false } });
  const forced = await markedExam();
  const orphanExam = await markedExam();
  const [c1, c2, c3] = [await candidate(), await candidate(), await candidate()];
  const p = await startAttempt(c1, paused);
  const f = await startAttempt(c2, forced);
  const o = await startAttempt(c3, orphanExam);
  await expire(p);
  await models.ExamDeployment.updateOne({ _id: paused.deploymentId }, { isPaused: true });
  await models.ExamSession.updateOne({ _id: f }, { startTime: new Date(Date.now() - 2 * MIN) });
  await models.ExamDeployment.updateOne({ _id: forced.deploymentId }, { status: 'COMPLETED', endTime: new Date(Date.now() - 1000) });
  await models.ExamSession.updateOne({ _id: o }, { startTime: new Date(Date.now() - 2 * MIN) });
  await models.ExamDeployment.deleteOne({ _id: orphanExam.deploymentId });

  const summary = await sweepStaleSessions();
  assert.ok(summary.skippedPaused >= 1);
  assert.ok(summary.orphaned >= 1);
  assert.equal((await models.ExamSession.findById(p)).status, 'in_progress', 'paused exam must be skipped');
  assert.equal((await models.ExamSession.findById(f)).status, 'auto_submitted', 'force-submitted: no grace');
  assert.equal((await models.ExamSession.findById(o)).status, 'in_progress');
});

test('F-4: sessions on unapproved quizzes are finalized (unblocking question edits) and excluded from rankings', async () => {
  const exam = await markedExam({ status: 'DRAFT' });
  const cand = await candidate();
  const session = await legacySession(cand, exam, ['B', 'Y'], { startedMinAgo: 5 });
  const blocked = await ctx.api.post(`/api/quizzes/${exam.quizId}/questions`, { token: examiner.token, body: { text: 'New?', options: ['a', 'b'], correctAnswer: 'a', marks: 1 } });
  assert.equal(blocked.status, 409, 'an in-progress session should block edits before the sweep');

  const summary = await sweepStaleSessions();
  assert.ok(summary.finalizedUnapproved >= 1);
  const stored = await models.ExamSession.findById(session._id);
  assert.equal(stored.status, 'auto_submitted');
  assert.equal(stored.score, 5); // -1 + 6 from the saved snapshot (scoring unchanged)

  const unblocked = await ctx.api.post(`/api/quizzes/${exam.quizId}/questions`, { token: examiner.token, body: { text: 'New?', options: ['a', 'b'], correctAnswer: 'a', marks: 1 } });
  assert.equal(unblocked.status, 201, JSON.stringify(unblocked.body));
  const board = await ctx.api.get('/api/attempts/leaderboard', { token: cand.token });
  assert.ok(!board.body.some((e) => String(e._id) === String(session._id)));
});

test('F-4: the sweep is idempotent and safe when several run at once, or race a submit', async () => {
  const exam = await markedExam();
  const cands = await Promise.all(Array.from({ length: 6 }, () => candidate()));
  const ids = [];
  for (const c of cands) {
    const id = await startAttempt(c, exam);
    await ctx.api.patch(`/api/attempts/${id}/save`, { token: c.token, body: { clientSeq: 1, responses: answersFor(exam, ['A', 'Y']) } });
    await expire(id);
    ids.push(id);
  }
  const [s1, s2, s3, lateSubmit] = await Promise.all([
    sweepStaleSessions(), sweepStaleSessions(), sweepStaleSessions(),
    ctx.api.post(`/api/attempts/${ids[0]}/submit`, { token: cands[0].token, body: { responses: answersFor(exam, ['B', 'X']) } }),
  ]);
  const total = [s1, s2, s3].reduce((n, s) => n + s.finalizedExpired, 0) + (lateSubmit.status === 200 ? 1 : 0);
  assert.equal(total, ids.length, 'each session finalized exactly once');
  for (const id of ids) {
    const s = await models.ExamSession.findById(id);
    assert.equal(s.status, 'auto_submitted');
    assert.equal(s.score, 10, 'snapshot scored, never the late answers');
  }
  const again = await sweepStaleSessions();
  assert.equal(again.finalizedExpired + again.finalizedUnapproved, 0);
});

test('F-4: the sweep pages through large backlogs (no starvation behind long-running exams)', async () => {
  const longExam = await markedExam({ duration: 600 });
  const shortExam = await markedExam({ duration: 10 });
  const running = [];
  for (let i = 0; i < 3; i += 1) {
    const c = await candidate();
    const id = await startAttempt(c, longExam);
    await models.ExamSession.updateOne({ _id: id }, { startTime: new Date(Date.now() - (300 + i) * MIN) });
    running.push(id);
  }
  const expiredIds = [];
  for (let i = 0; i < 3; i += 1) {
    const c = await candidate();
    const id = await startAttempt(c, shortExam);
    await expire(id, 10, 5 * MIN);
    expiredIds.push(id);
  }
  const summary = await sweepStaleSessions({ batchSize: 2 });
  for (const id of expiredIds) assert.equal((await models.ExamSession.findById(id)).status, 'auto_submitted');
  for (const id of running) assert.equal((await models.ExamSession.findById(id)).status, 'in_progress');
  assert.ok(summary.scanned >= 6);
});

test('F-4: the partial index for the sweep exists; the worker CLI runs a single pass', async () => {
  await models.ExamSession.init();
  const indexes = await models.ExamSession.collection.indexes();
  const idx = indexes.find((i) => i.name === 'in_progress_by_start_time');
  assert.ok(idx, 'index missing');
  assert.deepEqual(idx.key, { startTime: 1, _id: 1 });
  assert.deepEqual(idx.partialFilterExpression, { status: 'in_progress' });

  const exam = await markedExam();
  const cand = await candidate();
  const id = await startAttempt(cand, exam);
  await expire(id);
  const { stdout } = await run(process.execPath, ['scripts/sweepExpiredSessions.js', '--uri', dbUri, '--once'], { cwd: BACKEND });
  assert.match(stdout, /single pass/);
  assert.match(stdout, /finalizedExpired=\d+/);
  assert.equal((await models.ExamSession.findById(id)).status, 'auto_submitted');
});
