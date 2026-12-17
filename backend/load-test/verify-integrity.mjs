// Post-stage integrity check (local quizsphere_loadtest only):
//   * exactly one attempt per participating candidate, finalised as "submitted"
//   * stored answers equal each candidate's deterministic FINAL choices
//     (proves the last autosave/submit won and nothing was lost or mixed up)
//   * score / correct / incorrect / negative marks equal an independent
//     recomputation from the answer key (not the app's scoring code)
//   * no attempts left in progress, none for non-participants
// Usage: node load-test/verify-integrity.mjs <candidateCount> [label]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { assertLoadTestMongo, DEFAULT_LOADTEST_URI } from './guard.mjs';
import { optionText, correctIndex, finalChoiceIndex, skipsQuestion } from './k6/answers.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const N = Number(process.argv[2]);
const label = process.argv[3] || `vus-${N}`;
if (!Number.isInteger(N) || N < 1) throw new Error('usage: verify-integrity.mjs <candidateCount> [label]');
const uri = process.env.LOADTEST_MONGO_URI || DEFAULT_LOADTEST_URI;
assertLoadTestMongo(uri);
const ids = JSON.parse(fs.readFileSync(path.join(HERE, '.run', 'ids.json'), 'utf8'));

await mongoose.connect(uri);
const db = mongoose.connection.db;
const marks = (q) => (q % 3 === 0 ? 2 : 1);
const users = await db.collection('users').find({ email: /^lt-cand-/ }, { projection: { email: 1 } }).toArray();
const numberOf = new Map(users.map((u) => [u._id.toString(), Number(u.email.slice(8, 12))]));
const sessions = await db.collection('examsessions').find({ examDeployment: new mongoose.Types.ObjectId(ids.deploymentId) }).toArray();

const byCandidate = new Map();
for (const s of sessions) {
  const c = numberOf.get(s.candidate.toString());
  if (!byCandidate.has(c)) byCandidate.set(c, []);
  byCandidate.get(c).push(s);
}

const problems = { missing: [], duplicates: [], notSubmitted: [], answerMismatch: [], scoreMismatch: [], outsiders: [] };
let checkedAnswers = 0;
for (const [c] of byCandidate) if (!(c >= 1 && c <= N)) problems.outsiders.push(c);
for (let c = 1; c <= N; c += 1) {
  const list = byCandidate.get(c) || [];
  if (list.length === 0) { problems.missing.push(c); continue; }
  if (list.length > 1) problems.duplicates.push(c);
  const s = list[0];
  if (s.status !== 'submitted') { problems.notSubmitted.push(`${c}:${s.status}`); continue; }
  const stored = new Map((s.responses || []).map((r) => [r.question.toString(), r.selectedOption]));
  let score = 0; let correct = 0; let incorrect = 0; let negative = 0; let mismatch = false;
  ids.questionIds.forEach((qid, q) => {
    const expected = skipsQuestion(c, q) ? '' : optionText(q, finalChoiceIndex(c, q));
    const got = stored.get(qid) ?? '';
    checkedAnswers += 1;
    if (got !== expected) mismatch = true;
    if (expected === '') return;
    if (finalChoiceIndex(c, q) === correctIndex(q)) { score += marks(q); correct += 1; } else { score -= 0.25; negative += 0.25; incorrect += 1; }
  });
  if (mismatch) problems.answerMismatch.push(c);
  const expect = { score: Math.max(0, score), totalCorrect: correct, totalIncorrect: incorrect, totalNegativeMarks: negative };
  if (Math.abs(s.score - expect.score) > 1e-9 || s.totalCorrect !== correct || s.totalIncorrect !== incorrect
    || Math.abs(s.totalNegativeMarks - negative) > 1e-9) problems.scoreMismatch.push({ c, stored: { score: s.score, totalCorrect: s.totalCorrect, totalIncorrect: s.totalIncorrect, totalNegativeMarks: s.totalNegativeMarks }, expect });
}

const summary = {
  label, candidates: N, attempts: sessions.length, checkedAnswers,
  ok: Object.values(problems).every((v) => v.length === 0),
  counts: Object.fromEntries(Object.entries(problems).map(([k, v]) => [k, v.length])),
  samples: Object.fromEntries(Object.entries(problems).map(([k, v]) => [k, v.slice(0, 5)])),
};
fs.mkdirSync(path.join(HERE, 'results'), { recursive: true });
fs.writeFileSync(path.join(HERE, 'results', `integrity-${label}.json`), JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
await mongoose.disconnect();
process.exit(summary.ok ? 0 : 1);
