// Synthetic data for Phase F load tests. LOCAL quizsphere_loadtest ONLY.
//
//   node load-test/seed.mjs            full reseed (drops quizsphere_loadtest)
//   node load-test/seed.mjs --reset    keep data; delete attempts + notifications
//                                      for the target exam so a new stage starts clean
//
// Generates throwaway secrets in load-test/.run/env.json (gitignored) the first
// time; startApi.mjs uses the same file so encrypted answers match. Never reads
// backend/.env and never connects anywhere but the guarded local database.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { assertLoadTestMongo, DEFAULT_LOADTEST_URI } from './guard.mjs';
import { correctIndex, optionText, OPTIONS_PER_QUESTION } from './k6/answers.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RUN_DIR = path.join(HERE, '.run');
const ENV_FILE = path.join(RUN_DIR, 'env.json');
const IDS_FILE = path.join(RUN_DIR, 'ids.json');

const CONFIG = {
  candidates: 1000,
  examiners: 5,
  targetQuestions: 30,
  optionsPerQuestion: OPTIONS_PER_QUESTION,
  backgroundQuizzes: 200,
  backgroundQuestionsEach: 30,
  historySessions: 20000,
  examDurationMin: 60,
};

const uri = process.env.LOADTEST_MONGO_URI || DEFAULT_LOADTEST_URI;
assertLoadTestMongo(uri);

const randomPassword = () => `Lt-${crypto.randomBytes(9).toString('base64url')}9a!`;

const loadOrCreateRunEnv = () => {
  fs.mkdirSync(RUN_DIR, { recursive: true });
  if (fs.existsSync(ENV_FILE)) return JSON.parse(fs.readFileSync(ENV_FILE, 'utf8'));
  const env = {
    JWT_SECRET: crypto.randomBytes(48).toString('base64url'),
    ENCRYPTION_KEY: crypto.randomBytes(32).toString('hex'),
    ADMIN_EMAIL: 'lt-admin@loadtest.test',
    ADMIN_PASSWORD: randomPassword(),
    CANDIDATE_PASSWORD: randomPassword(),
  };
  fs.writeFileSync(ENV_FILE, JSON.stringify(env, null, 2));
  return env;
};

const runEnv = loadOrCreateRunEnv();
process.env.ENCRYPTION_KEY = runEnv.ENCRYPTION_KEY;
process.env.JWT_SECRET = runEnv.JWT_SECRET;

const { default: mongoose } = await import('mongoose');
const { default: bcrypt } = await import('bcrypt');
const { encrypt } = await import('../src/shared/utils/encryption.js');
const { default: User } = await import('../src/modules/users/user.model.js');
const { default: Course } = await import('../src/modules/courses/course.model.js');
const { default: Quiz } = await import('../src/modules/quizzes/quiz.model.js');
const { default: ExamDeployment } = await import('../src/modules/quizzes/examDeployment.model.js');
const { default: Question } = await import('../src/modules/questions/question.model.js');
const { default: ExamSession } = await import('../src/modules/exam-sessions/examSession.model.js');
const { default: Notification } = await import('../src/modules/notifications/notification.model.js');


const pad = (n) => String(n).padStart(4, '0');
const reset = process.argv.includes('--reset');

await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
const dbName = mongoose.connection.name;
assertLoadTestMongo(`mongodb://127.0.0.1/${dbName}`);
console.log(`Connected to local ${dbName}`);

if (reset) {
  const ids = JSON.parse(fs.readFileSync(IDS_FILE, 'utf8'));
  const deleted = await ExamSession.deleteMany({ examDeployment: ids.deploymentId });
  await Notification.deleteMany({ user: { $in: await User.find({ email: /^lt-cand-/ }).distinct('_id') } });
  // Fresh window so every stage has the full exam time available.
  await ExamDeployment.updateOne({ _id: ids.deploymentId }, {
    $set: { startTime: new Date(Date.now() - 2 * 60000), endTime: new Date(Date.now() + 6 * 3600000), status: 'LIVE' },
  });
  console.log(`Reset target exam: removed ${deleted.deletedCount} attempts`);
  await mongoose.disconnect();
  process.exit(0);
}

const t0 = Date.now();
await mongoose.connection.dropDatabase();

const course = await Course.create({ name: 'LoadTest Course', description: 'Synthetic' });
const examinerHash = await bcrypt.hash(runEnv.CANDIDATE_PASSWORD, 10);
const examiners = await User.insertMany(Array.from({ length: CONFIG.examiners }, (_, i) => ({
  name: `LT Examiner ${i + 1}`, email: `lt-exam-${pad(i + 1)}@loadtest.test`, password: examinerHash, role: 'examiner',
})));

// One bcrypt hash reused for every candidate (cost 10, same as registration).
const candidates = await User.insertMany(Array.from({ length: CONFIG.candidates }, (_, i) => ({
  name: `LT Candidate ${i + 1}`,
  email: `lt-cand-${pad(i + 1)}@loadtest.test`,
  password: examinerHash,
  role: 'candidate',
  course: course._id,
  universityCampus: 'LT Campus',
  branch: 'CSE',
  semester: 5,
  section: 'A',
})), { ordered: false });

// Target exam: individual marks with negative marking.
const targetQs = Array.from({ length: CONFIG.targetQuestions }, (_, q) => ({
  marks: q % 3 === 0 ? 2 : 1, negativeMarks: 0.25,
}));
const totalMarks = targetQs.reduce((s, q) => s + q.marks, 0);
const targetQuiz = await Quiz.create({
  title: 'LT Target Exam', course: course._id, examiner: examiners[0]._id,
  totalMarks, markDistributionType: 'individual', status: 'APPROVED',
});
const deployment = await ExamDeployment.create({
  quiz: targetQuiz._id, createdBy: examiners[0]._id, duration: CONFIG.examDurationMin,
  startTime: new Date(Date.now() - 2 * 60000), endTime: new Date(Date.now() + 6 * 3600000),
  status: 'LIVE', maxAttempts: 1,
});
const targetQuestionDocs = await Question.insertMany(targetQs.map((q, i) => ({
  quiz: targetQuiz._id,
  text: `Load test question ${i + 1}?`,
  options: Array.from({ length: CONFIG.optionsPerQuestion }, (_, k) => optionText(i, k)),
  correctAnswerEncrypted: encrypt(optionText(i, correctIndex(i))),
  marks: q.marks,
  negativeMarks: q.negativeMarks,
  order: i,
})));

// Background data: other approved, completed quizzes with questions and history.
const bgQuizzes = await Quiz.insertMany(Array.from({ length: CONFIG.backgroundQuizzes }, (_, i) => ({
  title: `LT Background ${i + 1}`, course: course._id, examiner: examiners[i % examiners.length]._id,
  totalMarks: CONFIG.backgroundQuestionsEach, markDistributionType: 'equal', status: 'APPROVED',
})));
const past = new Date(Date.now() - 30 * 86400000);
const bgDeployments = await ExamDeployment.insertMany(bgQuizzes.map((qz, i) => ({
  quiz: qz._id, createdBy: qz.examiner, duration: 30,
  startTime: past, endTime: new Date(past.getTime() + 3600000), status: 'COMPLETED',
  universityCampus: i % 2 ? 'LT Campus' : 'Other Campus',
})));
const bgAnswer = encrypt('Option A');
const bgQuestionIds = [];
for (let b = 0; b < bgQuizzes.length; b += 20) {
  const docs = [];
  for (const qz of bgQuizzes.slice(b, b + 20)) {
    for (let q = 0; q < CONFIG.backgroundQuestionsEach; q += 1) {
      docs.push({ quiz: qz._id, text: `Background ${q + 1}?`, options: ['Option A', 'Option B', 'Option C', 'Option D'], correctAnswerEncrypted: bgAnswer, marks: 1, negativeMarks: 0 });
    }
  }
  const inserted = await Question.insertMany(docs, { ordered: false });
  bgQuestionIds.push(...inserted.map((d) => d._id));
}
for (let s = 0; s < CONFIG.historySessions; s += 2000) {
  const docs = [];
  for (let k = s; k < Math.min(s + 2000, CONFIG.historySessions); k += 1) {
    const dep = bgDeployments[k % bgDeployments.length];
    docs.push({
      candidate: candidates[k % candidates.length]._id, examDeployment: dep._id,
      startTime: dep.startTime, endTime: new Date(dep.startTime.getTime() + 20 * 60000),
      status: k % 7 ? 'submitted' : 'auto_submitted', score: k % 31,
      totalCorrect: k % 31, totalIncorrect: 30 - (k % 31), responses: [],
    });
  }
  await ExamSession.insertMany(docs, { ordered: false });
}

const ids = {
  createdAt: new Date().toISOString(),
  dbName,
  courseId: course._id.toString(),
  quizId: targetQuiz._id.toString(),
  deploymentId: deployment._id.toString(),
  questionIds: targetQuestionDocs.map((d) => d._id.toString()),
  totalMarks,
  config: CONFIG,
};
fs.writeFileSync(IDS_FILE, JSON.stringify(ids, null, 2));

const counts = {
  users: await User.countDocuments(), quizzes: await Quiz.countDocuments(),
  deployments: await ExamDeployment.countDocuments(), questions: await Question.countDocuments(),
  sessions: await ExamSession.countDocuments(),
};
console.log(`Seeded ${dbName} in ${((Date.now() - t0) / 1000).toFixed(1)} s`, counts);
await mongoose.disconnect();
