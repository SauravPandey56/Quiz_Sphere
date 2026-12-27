import test from 'node:test';
import assert from 'node:assert/strict';
import { answerAccuracy, resultInsights, secondsTaken } from '../src/features/exam/utils/resultInsights.js';

const result = (extra) => ({ totalCorrect: 8, totalIncorrect: 2, totalNegativeMarks: 0, startTime: '2026-06-01T10:00:00Z', endTime: '2026-06-01T10:20:00Z', ...extra });

test('accuracy ignores unanswered questions and is null without answers', () => {
  assert.equal(answerAccuracy(result()), 80);
  assert.equal(answerAccuracy({}), null);
});

test('time taken is null when the times are missing or reversed', () => {
  assert.equal(secondsTaken(result()), 1200);
  assert.equal(secondsTaken({}), null);
  assert.equal(secondsTaken(result({ endTime: '2026-06-01T09:00:00Z' })), null);
});

test('a strong result lists strengths and no improvements', () => {
  const { strengths, improvements } = resultInsights({ result: result(), quiz: { duration: 30 }, scorePct: 80, questionCount: 10, averagePct: 60 });
  assert.equal(improvements.length, 0);
  assert.ok(strengths.some((s) => s.includes('all 10 questions')));
  assert.ok(strengths.some((s) => s.includes('20 points above')));
});

test('one correct answer in a mostly empty quiz is not called a strength', () => {
  const { strengths } = resultInsights({ result: result({ totalCorrect: 1, totalIncorrect: 0 }), quiz: { duration: 30 }, scorePct: 8, questionCount: 12, averagePct: null });
  assert.deepEqual(strengths, []);
});

test('a weak result names what to work on', () => {
  const weak = result({ totalCorrect: 2, totalIncorrect: 4, totalNegativeMarks: 1, endTime: '2026-06-01T10:05:00Z' });
  const { improvements } = resultInsights({ result: weak, quiz: { duration: 30 }, scorePct: 10, questionCount: 10, averagePct: 60 });
  assert.ok(improvements.some((s) => s.includes('4 of 10 questions unanswered')));
  assert.ok(improvements.some((s) => s.includes('1 mark.')));
  assert.ok(improvements.some((s) => s.includes('50 points below')));
  assert.ok(improvements.some((s) => s.includes('less than half of the time')));
});

test('unknown questions and a first quiz produce no made-up statements', () => {
  const { strengths, improvements } = resultInsights({ result: result({ totalCorrect: 0, totalIncorrect: 0 }), quiz: {}, scorePct: null, questionCount: null, averagePct: null });
  assert.deepEqual({ strengths, improvements }, { strengths: [], improvements: [] });
});
