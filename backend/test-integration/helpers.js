// Shared harness for Phase E HTTP integration tests.
//
// Starts the real Express app (createApp) on an ephemeral port, connected to a
// throwaway database on a LOCAL MongoDB. It refuses to run against any
// non-local host, and every database name it uses starts with
// "quizsphere_phase_e_" and is dropped before and after each test file.
//
// It never loads backend/.env, so production secrets and the Atlas URI are not
// used. Configure with TEST_MONGO_BASE_URI (default mongodb://127.0.0.1:27017).
import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

process.env.JWT_SECRET = 'phase-e-integration-secret';
process.env.ENCRYPTION_KEY = 'a'.repeat(64);
delete process.env.CORS_ORIGINS;

const BASE_URI = process.env.TEST_MONGO_BASE_URI || 'mongodb://127.0.0.1:27017';
const LOCAL_HOST = /^mongodb:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?\/?$/;
if (!LOCAL_HOST.test(BASE_URI)) {
  throw new Error(`Refusing to run integration tests against a non-local MongoDB (${BASE_URI}).`);
}

export const PASSWORD = 'Phase-E-Pass1!';

const { createApp } = await import('../src/app.js');
const { default: User } = await import('../src/modules/users/user.model.js');
const { default: Course } = await import('../src/modules/courses/course.model.js');
const { default: Quiz } = await import('../src/modules/quizzes/quiz.model.js');
const { default: ExamDeployment } = await import('../src/modules/quizzes/examDeployment.model.js');
const { default: ExamSession } = await import('../src/modules/exam-sessions/examSession.model.js');
const { default: Question } = await import('../src/modules/questions/question.model.js');
const { default: Feedback } = await import('../src/modules/feedback/feedback.model.js');
const { default: Notification } = await import('../src/modules/notifications/notification.model.js');
const { default: SystemSetting } = await import('../src/modules/settings/systemSetting.model.js');
const { encrypt } = await import('../src/shared/utils/encryption.js');
const { authLimiter, loginFloodLimiter } = await import('../src/shared/middleware/rateLimiter.js');
const { issueAdminSession } = await import('../src/modules/admin/adminAuth.service.js');
const { default: AdminSession } = await import('../src/modules/admin/adminSession.model.js');
const { default: LoginThrottle } = await import('../src/modules/admin/loginThrottle.model.js');
const { default: AuditLog } = await import('../src/modules/audit/auditLog.model.js');
const { ADMIN_COOKIE_NAME } = await import('../src/config/security.js');

// Admins authenticate with the HttpOnly session cookie + CSRF header (admin
// portal), not a Bearer token. createUser('admin') issues a real admin session
// and returns its cookie token as `token`; request() sends any such token as
// the cookie plus its CSRF header, so existing tests keep passing `token`.
const adminSessions = new Map();

// Auth throttling: /register uses the IP-keyed authLimiter, /login uses the
// IP flood ceiling plus MongoDB failed-login counters ("login-*" keys). All
// test traffic comes from loopback, so files that are not testing the limits
// reset them between tests.
export const resetAuthRateLimit = async () => {
  for (const key of ['127.0.0.1', '::ffff:127.0.0.1', '::1']) {
    await authLimiter.resetKey(key);
    await loginFloodLimiter.resetKey(key);
  }
  if (mongoose.connection.readyState === 1) await LoginThrottle.deleteMany({ key: /^login-/ });
};

export const models = { User, Course, Quiz, ExamDeployment, ExamSession, Question, Feedback, Notification, SystemSetting, AdminSession, LoginThrottle, AuditLog };

let passwordHash;

export const startIntegration = async (name, { corsOrigins } = {}) => {
  assert.match(name, /^[a-z0-9_]+$/);
  if (corsOrigins) process.env.CORS_ORIGINS = corsOrigins;
  else delete process.env.CORS_ORIGINS;

  const dbName = `quizsphere_phase_e_${name}`;
  await mongoose.connect(`${BASE_URI.replace(/\/$/, '')}/${dbName}`, { serverSelectionTimeoutMS: 5000 });
  assert.equal(mongoose.connection.name, dbName);
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(models).map((m) => m.syncIndexes()));

  passwordHash ??= await bcrypt.hash(PASSWORD, 10);

  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const request = async (method, path, { token, body, headers = {}, rawBody } = {}) => {
    const finalHeaders = { ...headers };
    const adminSession = token ? adminSessions.get(token) : undefined;
    if (adminSession) {
      finalHeaders.Cookie = [finalHeaders.Cookie, `${ADMIN_COOKIE_NAME}=${token}`].filter(Boolean).join('; ');
      finalHeaders['X-CSRF-Token'] ??= adminSession.csrfToken;
    } else if (token) {
      finalHeaders.Authorization = `Bearer ${token}`;
    }
    let payload;
    if (rawBody !== undefined) {
      payload = rawBody;
      finalHeaders['Content-Type'] ??= 'application/json';
    } else if (body !== undefined && method !== 'GET') {
      payload = JSON.stringify(body);
      finalHeaders['Content-Type'] = 'application/json';
    }
    const res = await fetch(`${baseUrl}${path}`, { method, headers: finalHeaders, body: payload });
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = null; }
    return { status: res.status, body: json, text, headers: res.headers };
  };

  const api = {
    get: (p, o) => request('GET', p, o),
    post: (p, o) => request('POST', p, o),
    put: (p, o) => request('PUT', p, o),
    patch: (p, o) => request('PATCH', p, o),
    delete: (p, o) => request('DELETE', p, o),
  };

  let seq = 0;
  const uniq = () => `${Date.now().toString(36)}${(seq += 1)}`;

  const createCourse = async (courseName = `Course ${uniq()}`) => Course.create({ name: courseName });

  const createUser = async (role, overrides = {}) => {
    const course = role === 'candidate' && !overrides.course ? (await createCourse())._id : overrides.course;
    const user = await User.create({
      name: `${role} ${uniq()}`,
      email: `${role}.${uniq()}@phase-e.test`,
      password: passwordHash,
      role,
      ...overrides,
      course,
    });
    if (role === 'admin') {
      const session = await issueAdminSession(user);
      adminSessions.set(session.token, session);
      return { user, token: session.token, csrfToken: session.csrfToken, id: user._id.toString() };
    }
    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '1h' });
    return { user, token, id: user._id.toString() };
  };

  // Creates quiz + deployment directly in the DB (bypasses the API so a test
  // can set up any lifecycle state). Questions get encrypted answers.
  const createExam = async ({
    examiner,
    course,
    status = 'APPROVED',
    totalMarks = 10,
    markDistributionType = 'equal',
    startOffsetMin = -5,
    duration = 60,
    deployment = {},
    questions = [
      { text: 'Q1?', options: ['A', 'B', 'C'], correctAnswer: 'A', marks: 1, negativeMarks: 0 },
      { text: 'Q2?', options: ['X', 'Y'], correctAnswer: 'Y', marks: 1, negativeMarks: 0 },
    ],
    quiz: quizOverrides = {},
  }) => {
    const quiz = await Quiz.create({
      title: `Exam ${uniq()}`,
      course,
      examiner,
      totalMarks,
      markDistributionType,
      status,
      ...quizOverrides,
    });
    const start = new Date(Date.now() + startOffsetMin * 60000);
    const dep = await ExamDeployment.create({
      quiz: quiz._id,
      createdBy: examiner,
      duration,
      startTime: start,
      endTime: new Date(start.getTime() + duration * 60000),
      status: 'SCHEDULED',
      ...deployment,
    });
    const created = [];
    for (const [i, q] of questions.entries()) {
      created.push(await Question.create({
        quiz: quiz._id,
        text: q.text,
        options: q.options,
        correctAnswerEncrypted: encrypt(q.correctAnswer),
        marks: q.marks ?? 1,
        negativeMarks: q.negativeMarks ?? 0,
        ...(q.order !== undefined ? { order: q.order } : {}),
        ...(q.createdAt ? { createdAt: q.createdAt } : {}),
      }));
      void i;
    }
    return { quiz, deployment: dep, questions: created, quizId: quiz._id.toString(), deploymentId: dep._id.toString() };
  };

  const stop = async () => {
    await new Promise((resolve) => server.close(resolve));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  };

  return { api, baseUrl, createUser, createCourse, createExam, stop, uniq };
};

export const signToken = (payload, { secret = process.env.JWT_SECRET, ...options } = {}) =>
  jwt.sign(payload, secret, options);

export const FAKE_ID = '0123456789abcdef01234567';
