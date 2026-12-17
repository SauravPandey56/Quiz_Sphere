// Phase F — primary scenario: N candidates take ONE exam at the same time.
//
//   k6 run -e VUS=100 -e LABEL=stage-100 load-test/k6/exam.js
//
// Each VU is one candidate (lt-cand-NNNN, numbered by VU id) and runs exactly
// one realistic exam journey: arrive within START_WINDOW_S, log in, open the
// dashboard, start the exam, load questions, answer 30 questions with think
// time (autosaving every change, polling exam status every 30 s), submit, and
// view the result. Every 10th candidate also fires a duplicate submit to
// check exactly-once finalisation. Target: http://127.0.0.1 only.
import http from 'k6/http';
import exec from 'k6/execution';
import { check, sleep } from 'k6';
import { Counter, Trend } from 'k6/metrics';
import {
  OPTIONS_PER_QUESTION, optionText, finalChoiceIndex, firstChoiceIndex, changesAnswer, skipsQuestion,
} from './answers.js';

const BASE = __ENV.BASE_URL || 'http://127.0.0.1:5100';
if (!/^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(BASE)) {
  throw new Error(`Refusing non-loopback target ${BASE}`);
}
const VUS = Number(__ENV.VUS || 5);
const LABEL = __ENV.LABEL || `vus-${VUS}`;
const START_WINDOW_S = Number(__ENV.START_WINDOW_S || 60);
const THINK_MIN = Number(__ENV.THINK_MIN || 4);
const THINK_MAX = Number(__ENV.THINK_MAX || 16);
const POLL_EVERY_S = 30;

const ids = JSON.parse(open('../.run/ids.json'));
const runEnv = JSON.parse(open('../.run/env.json'));
const PASSWORD = runEnv.CANDIDATE_PASSWORD;

const submitAccepted = new Counter('submit_accepted');
const duplicateDoubleAccepted = new Counter('duplicate_submit_double_accepted');
const answerLeak = new Counter('answer_key_leaked');
const examMinutes = new Trend('exam_journey_minutes');

const p = (p95, p99) => [`p(95)<${p95}`, `p(99)<${p99}`];

export const options = {
  scenarios: {
    exam: {
      executor: 'per-vu-iterations',
      vus: VUS,
      iterations: 1,
      maxDuration: '25m',
      gracefulStop: '60s',
    },
  },
  thresholds: {
    // Plan §8 targets (pass/fail).
    'http_req_duration{name:save}': p(300, 800),
    'http_req_duration{name:start}': p(800, 2000),
    'http_req_duration{name:questions}': p(800, 2000),
    'http_req_duration{name:attempt_get}': p(800, 2000),
    'http_req_duration{name:submit}': p(1000, 2500),
    'http_req_duration{name:submit_race}': p(1000, 2500),
    'http_req_failed{name:submit_race}': ['rate<0.001'],
    'http_req_duration{name:quiz_list}': p(500, 1500),
    'http_req_duration{name:status}': p(500, 1500),
    'http_req_duration{name:notifications}': p(500, 1500),
    'http_req_duration{name:result}': p(1000, 2500),
    'http_req_duration{name:leaderboard}': p(1000, 2500),
    'http_req_duration{name:my_attempts}': p(1000, 2500),
    'http_req_duration{name:login}': p(1500, 3000),
    'http_req_failed{name:save}': ['rate<0.001'],
    'http_req_failed{name:submit}': ['rate<0.001'],
    checks: ['rate>0.995'],
    answer_key_leaked: ['count==0'],
    duplicate_submit_double_accepted: ['count==0'],
    // Safety stops: end the stage instead of forcing load the laptop can't take.
    http_req_failed: [{ threshold: 'rate<0.05', abortOnFail: true, delayAbortEval: '1m' }],
    http_req_duration: [{ threshold: 'p(95)<5000', abortOnFail: true, delayAbortEval: '2m' }],
  },
  // Expected 4xx (duplicate submit) are not counted as failures.
  setupTimeout: '30s',
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max', 'count'],
};

const json = (body) => ({ headers: { 'Content-Type': 'application/json' }, tags: {} });
const authed = (token, name) => ({ headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, tags: { name } });
const rand = (min, max) => min + Math.random() * (max - min);

export default function () {
  const c = exec.vu.idInTest; // candidate number 1..N
  const email = `lt-cand-${String(c).padStart(4, '0')}@loadtest.test`;
  const journeyStart = Date.now();
  sleep(rand(0, START_WINDOW_S)); // arrivals spread over the start window

  const login = http.post(`${BASE}/api/auth/login`, JSON.stringify({ email, password: PASSWORD }), { ...json(), tags: { name: 'login' } });
  if (!check(login, { 'login 200': (r) => r.status === 200 && Boolean(r.json('token')) })) return;
  const token = login.json('token');

  const list = http.get(`${BASE}/api/quizzes?page=1&limit=50`, authed(token, 'quiz_list'));
  check(list, { 'quiz list shows target exam': (r) => r.status === 200 && (r.json('quizzes') || []).some((q) => q.deploymentId === ids.deploymentId || q._id === ids.deploymentId) });
  http.get(`${BASE}/api/notifications`, authed(token, 'notifications'));

  const start = http.post(`${BASE}/api/attempts`, JSON.stringify({ deploymentId: ids.deploymentId }), authed(token, 'start'));
  if (!check(start, { 'start 2xx': (r) => r.status === 200 || r.status === 201 })) return;
  const attemptId = start.json('_id');

  const attempt = http.get(`${BASE}/api/attempts/${attemptId}`, authed(token, 'attempt_get'));
  check(attempt, { 'attempt loads': (r) => r.status === 200 });
  const questions = http.get(`${BASE}/api/quizzes/${ids.quizId}/questions`, authed(token, 'questions'));
  const qOk = check(questions, { 'questions 200 with 30 items': (r) => r.status === 200 && (r.json() || []).length === ids.questionIds.length });
  if (qOk && /correctAnswer/i.test(questions.body)) answerLeak.add(1);
  http.get(`${BASE}/api/quizzes/${ids.deploymentId}`, authed(token, 'status'));

  const answers = {};
  let seq = 0;
  let lastPoll = Date.now();
  const save = () => {
    seq += 1;
    const responses = Object.entries(answers).map(([questionId, selectedOption]) => ({ questionId, selectedOption }));
    const r = http.patch(`${BASE}/api/attempts/${attemptId}/save`, JSON.stringify({ responses, clientSeq: seq }), authed(token, 'save'));
    check(r, { 'save 200': (res) => res.status === 200 });
  };

  for (let q = 0; q < ids.questionIds.length; q += 1) {
    sleep(rand(THINK_MIN, THINK_MAX));
    if ((Date.now() - lastPoll) / 1000 >= POLL_EVERY_S) {
      http.get(`${BASE}/api/quizzes/${ids.deploymentId}`, authed(token, 'status'));
      lastPoll = Date.now();
    }
    if (skipsQuestion(c, q)) continue;
    const qid = ids.questionIds[q];
    if (changesAnswer(c, q)) {
      answers[qid] = optionText(q, firstChoiceIndex(c, q) % OPTIONS_PER_QUESTION);
      save();
      sleep(rand(1, 3));
    }
    answers[qid] = optionText(q, finalChoiceIndex(c, q));
    save();
  }

  const finalResponses = ids.questionIds
    .filter((qid) => answers[qid] !== undefined)
    .map((qid) => ({ questionId: qid, selectedOption: answers[qid] }));
  const submitBody = JSON.stringify({ responses: finalResponses });

  if (c % 10 === 0) {
    const [a, b] = http.batch([
      ['POST', `${BASE}/api/attempts/${attemptId}/submit`, submitBody, { ...authed(token, 'submit_race'), responseCallback: http.expectedStatuses(200, 400, 403, 409) }],
      ['POST', `${BASE}/api/attempts/${attemptId}/submit`, submitBody, { ...authed(token, 'submit_race'), responseCallback: http.expectedStatuses(200, 400, 403, 409) }],
    ]);
    const okCount = [a, b].filter((r) => r.status === 200).length;
    if (okCount > 1) duplicateDoubleAccepted.add(1);
    if (okCount >= 1) submitAccepted.add(1);
    check(null, { 'duplicate submit: exactly one accepted': () => okCount === 1 });
  } else {
    const s = http.post(`${BASE}/api/attempts/${attemptId}/submit`, submitBody, authed(token, 'submit'));
    if (check(s, { 'submit 200': (r) => r.status === 200 })) submitAccepted.add(1);
  }

  const result = http.get(`${BASE}/api/attempts/${attemptId}`, authed(token, 'result'));
  check(result, { 'result has score': (r) => r.status === 200 && typeof r.json('score') === 'number' });
  if (c % 10 === 1) {
    http.get(`${BASE}/api/attempts/leaderboard`, authed(token, 'leaderboard'));
    http.get(`${BASE}/api/attempts`, authed(token, 'my_attempts'));
  }
  examMinutes.add((Date.now() - journeyStart) / 60000);
}

export function handleSummary(data) {
  const pick = (name) => data.metrics[`http_req_duration{name:${name}}`]?.values;
  const rows = ['login', 'quiz_list', 'notifications', 'start', 'attempt_get', 'questions', 'status', 'save', 'submit', 'submit_race', 'result', 'leaderboard', 'my_attempts']
    .map((n) => {
      const v = pick(n);
      return v ? `${n.padEnd(14)} n=${String(v.count).padStart(6)}  p50=${v.med.toFixed(0).padStart(6)}  p95=${v['p(95)'].toFixed(0).padStart(6)}  p99=${v['p(99)'].toFixed(0).padStart(6)}  max=${v.max.toFixed(0).padStart(6)} ms` : `${n.padEnd(14)} (no requests)`;
    });
  const failed = Object.entries(data.metrics)
    .filter(([, m]) => m.thresholds && Object.values(m.thresholds).some((t) => !t.ok))
    .map(([k]) => k);
  const m = data.metrics;
  const text = [
    `\n=== ${LABEL}: ${VUS} candidates ===`,
    ...rows,
    `requests=${m.http_reqs?.values.count} rate=${m.http_reqs?.values.rate.toFixed(1)}/s  failed=${((m.http_req_failed?.values.rate || 0) * 100).toFixed(2)}%  checks=${((m.checks?.values.rate || 0) * 100).toFixed(2)}%`,
    `submits accepted=${m.submit_accepted?.values.count || 0}  duplicate double-accepted=${m.duplicate_submit_double_accepted?.values.count || 0}  answer leaks=${m.answer_key_leaked?.values.count || 0}`,
    `thresholds failed: ${failed.length ? failed.join(', ') : 'none'}`,
    '',
  ].join('\n');
  return {
    stdout: text,
    [`results/summary-${LABEL}.json`]: JSON.stringify(data, null, 2),
  };
}
