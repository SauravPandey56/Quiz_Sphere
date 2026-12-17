// MongoDB query evidence for the load-test database (local only).
//   node load-test/profile.mjs on      enable profiler (slow ops >= SLOWMS, default 20 ms), clear old data
//   node load-test/profile.mjs report <label>   aggregate system.profile + explain() hot queries
//   node load-test/profile.mjs off
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { assertLoadTestMongo, DEFAULT_LOADTEST_URI } from './guard.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const [mode, label = 'run'] = process.argv.slice(2);
const uri = process.env.LOADTEST_MONGO_URI || DEFAULT_LOADTEST_URI;
assertLoadTestMongo(uri);
await mongoose.connect(uri);
const db = mongoose.connection.db;
const slowms = Number(process.env.SLOWMS || 20);

if (mode === 'on') {
  await db.command({ profile: 0 });
  await db.collection('system.profile').drop().catch(() => {});
  await db.command({ profile: 1, slowms });
  console.log(`profiler on (slowms=${slowms})`);
} else if (mode === 'off') {
  await db.command({ profile: 0 });
  console.log('profiler off');
} else if (mode === 'report') {
  const groups = await db.collection('system.profile').aggregate([
    { $match: { ns: { $not: /system\./ } } },
    { $group: {
      _id: { ns: '$ns', op: '$op', plan: '$planSummary', cmd: { $ifNull: ['$command.find', { $ifNull: ['$command.findAndModify', { $ifNull: ['$command.aggregate', { $ifNull: ['$command.count', '$command.update'] }] }] }] } },
      count: { $sum: 1 }, avgMs: { $avg: '$millis' }, maxMs: { $max: '$millis' },
      avgDocsExamined: { $avg: '$docsExamined' }, avgKeysExamined: { $avg: '$keysExamined' }, avgReturned: { $avg: '$nreturned' },
    } },
    { $sort: { count: -1 } }, { $limit: 25 },
  ]).toArray();

  const ids = JSON.parse(fs.readFileSync(path.join(HERE, '.run', 'ids.json'), 'utf8'));
  const oid = (s) => new mongoose.Types.ObjectId(s);
  const explain = async (name, coll, filter, extra = {}) => {
    let cursor = db.collection(coll).find(filter);
    if (extra.sort) cursor = cursor.sort(extra.sort);
    if (extra.limit) cursor = cursor.limit(extra.limit);
    const e = await cursor.explain('executionStats');
    const stage = (p) => (p ? `${p.stage}${p.inputStage ? `<${stage(p.inputStage)}` : ''}` : '');
    return { name, plan: stage(e.queryPlanner.winningPlan.queryPlan || e.queryPlanner.winningPlan), ms: e.executionStats.executionTimeMillis, docsExamined: e.executionStats.totalDocsExamined, keysExamined: e.executionStats.totalKeysExamined, returned: e.executionStats.nReturned };
  };
  const anyCandidate = await db.collection('users').findOne({ email: 'lt-cand-0001@loadtest.test' });
  const approved = await db.collection('quizzes').find({ status: 'APPROVED', isActive: true }).project({ _id: 1 }).toArray();
  const explains = [
    await explain('Question.find({quiz}) — start/save/submit', 'questions', { quiz: oid(ids.quizId) }),
    await explain('ExamSession attempts per candidate+deployment — start', 'examsessions', { candidate: anyCandidate._id, examDeployment: oid(ids.deploymentId) }),
    await explain('ExamSession history by candidate — my attempts', 'examsessions', { candidate: anyCandidate._id }),
    await explain('Leaderboard finished sessions', 'examsessions', { status: { $in: ['submitted', 'auto_submitted'] }, examDeployment: { $in: (await db.collection('examdeployments').find({}).project({ _id: 1 }).toArray()).map((d) => d._id) } }, { sort: { score: -1, endTime: 1 }, limit: 100 }),
    await explain('Quiz approved list — every candidate quiz list', 'quizzes', { status: 'APPROVED', isActive: true }),
    await explain('Candidate deployments — quiz list', 'examdeployments', { quiz: { $in: approved.map((q) => q._id) }, status: { $in: ['SCHEDULED', 'UPCOMING', 'LIVE'] }, startTime: { $lte: new Date(Date.now() + 3600000) } }),
  ];
  const counts = Object.fromEntries(await Promise.all(['questions', 'examsessions', 'quizzes', 'examdeployments', 'users'].map(async (c) => [c, await db.collection(c).estimatedDocumentCount()])));
  const report = { label, slowms, collectionCounts: counts, slowOps: groups, explains };
  fs.mkdirSync(path.join(HERE, 'results'), { recursive: true });
  fs.writeFileSync(path.join(HERE, 'results', `profile-${label}.json`), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ counts, explains, topSlow: groups.slice(0, 12).map((g) => ({ ...g._id, count: g.count, avgMs: Math.round(g.avgMs), maxMs: g.maxMs, avgDocsExamined: Math.round(g.avgDocsExamined || 0) })) }, null, 2));
} else {
  console.log('usage: profile.mjs on|off|report <label>');
}
await mongoose.disconnect();
