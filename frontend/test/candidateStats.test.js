import test from 'node:test';
import assert from 'node:assert/strict';
import { candidateSummary, completionProgress, learningStreak, quizPhase, scoreHistory } from '../src/features/candidate/utils/candidateStats.js';

const NOW = new Date('2026-06-15T12:00:00').getTime();
const at = (minutes) => new Date(NOW + minutes * 60000).toISOString();
const quiz = (extra) => ({ _id: 'd1', deploymentId: 'd1', quizId: 'q1', startTime: at(-30), endTime: at(30), state: 'LIVE', ...extra });
const attempt = (status, extra) => ({ _id: 'a1', deploymentId: 'd1', quizId: 'q1', quiz: { _id: 'q1', totalMarks: 20 }, status, ...extra });

test('quizPhase follows the exam window and the candidate\'s own attempts', () => {
  assert.equal(quizPhase(quiz(), [], NOW), 'live');
  assert.equal(quizPhase(quiz(), [attempt('in-progress')], NOW), 'resume');
  assert.equal(quizPhase(quiz({ isPaused: true }), [attempt('in-progress')], NOW), 'paused');
  assert.equal(quizPhase(quiz(), [attempt('completed')], NOW), 'completed');
  assert.equal(quizPhase(quiz({ startTime: at(5) }), [], NOW), 'prepare');
  assert.equal(quizPhase(quiz({ startTime: at(20) }), [], NOW), 'upcoming');
  assert.equal(quizPhase(quiz({ startTime: at(-60), endTime: at(-30) }), [], NOW), 'missed');
});

test('quizPhase offers a retake once, and only when retakes are on', () => {
  const retakeable = quiz({ allowRetake: true });
  assert.equal(quizPhase(retakeable, [attempt('completed')], NOW), 'retake');
  assert.equal(quizPhase(retakeable, [attempt('completed'), attempt('completed', { _id: 'a2' })], NOW), 'completed');
});

test('candidateSummary reports accuracy, and null without answers', () => {
  assert.equal(candidateSummary([]).accuracy, null);
  assert.equal(candidateSummary([]).avgPct, null);
  const summary = candidateSummary([
    { score: 10, quiz: { totalMarks: 20 }, totalCorrect: 3, totalIncorrect: 1, totalNegativeMarks: 0.5 },
    { score: 20, quiz: { totalMarks: 20 }, totalCorrect: 4, totalIncorrect: 0 },
  ]);
  assert.equal(summary.completed, 2);
  assert.equal(summary.avgPct, 75);
  assert.equal(summary.bestPct, 100);
  assert.equal(summary.accuracy, 88);
  assert.equal(summary.negative, 0.5);
});

test('completionProgress counts only quizzes that have opened', () => {
  const quizzes = [quiz(), quiz({ _id: 'd2', deploymentId: 'd2', quizId: 'q2' }), quiz({ _id: 'd3', deploymentId: 'd3', quizId: 'q3', startTime: at(60) })];
  assert.deepEqual(completionProgress(quizzes, [attempt('completed')], NOW), { done: 1, opened: 2, pct: 50 });
  assert.equal(completionProgress([], [], NOW).pct, null);
});

test('learningStreak counts consecutive days and survives until the day is over', () => {
  const now = new Date('2026-06-15T09:00:00');
  const on = (day) => ({ endTime: new Date(`2026-06-${day}T18:00:00`).toISOString() });
  assert.equal(learningStreak([], now), 0);
  assert.equal(learningStreak([on('14'), on('13'), on('13'), on('11')], now), 2);
  assert.equal(learningStreak([on('13')], now), 0);
});

test('scoreHistory is ordered oldest first and skips attempts without a score base', () => {
  const rows = scoreHistory([
    { _id: 'new', score: 5, quiz: { title: 'B', totalMarks: 10 }, endTime: '2026-06-02T10:00:00Z' },
    { _id: 'old', score: 9, quiz: { title: 'A', totalMarks: 10 }, endTime: '2026-06-01T10:00:00Z' },
    { _id: 'none', score: 9, quiz: { title: 'C' }, endTime: '2026-06-03T10:00:00Z' },
  ]);
  assert.deepEqual(rows.map((r) => [r.id, r.avgPct]), [['old', 90], ['new', 50]]);
});
