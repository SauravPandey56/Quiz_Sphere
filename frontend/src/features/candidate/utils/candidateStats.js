// What a candidate's quizzes and attempts add up to. Everything here comes from
// the quiz list and the candidate's own attempts; empty input gives null or 0.
import { attemptDate, performanceSummary, scorePercent } from '../../admin/utils/adminMetrics.js';
import { attemptBelongsToQuiz } from './liveExams.js';

const PREPARE_WINDOW_MS = 10 * 60 * 1000;
const time = (value) => (value ? new Date(value).getTime() : NaN);

/**
 * What the candidate can do with a quiz right now:
 *   resume | live | retake | paused | prepare | upcoming | completed | missed
 * The server has the final say when an exam is opened; this only picks the UI.
 */
export const quizPhase = (quiz, attempts, now = Date.now()) => {
  const start = time(quiz.startTime);
  const end = time(quiz.endTime);
  const own = (attempts || []).filter((a) => attemptBelongsToQuiz(a, quiz));
  const finished = own.filter((a) => a.status === 'completed').length;

  if (now < start) return start - now <= PREPARE_WINDOW_MS ? 'prepare' : 'upcoming';
  if (start <= now && now <= end && quiz.state !== 'COMPLETED') {
    if (own.length > finished) return quiz.isPaused ? 'paused' : 'resume';
    if (finished === 0) return quiz.isPaused ? 'paused' : 'live';
    // The server allows two attempts when retakes are on.
    return quiz.allowRetake && finished < 2 && !quiz.isPaused ? 'retake' : 'completed';
  }
  return finished > 0 ? 'completed' : 'missed';
};

/** Score, accuracy and marks lost across completed attempts. */
export const candidateSummary = (completed) => {
  const sum = (key) => completed.reduce((total, a) => total + (Number(a[key]) || 0), 0);
  const correct = sum('totalCorrect');
  const incorrect = sum('totalIncorrect');
  const { avgPct, bestPct } = performanceSummary(completed);
  return {
    completed: completed.length,
    avgPct,
    bestPct,
    correct,
    incorrect,
    negative: sum('totalNegativeMarks'),
    accuracy: correct + incorrect > 0 ? Math.round((correct / (correct + incorrect)) * 100) : null,
  };
};

/** Share of the quizzes opened so far that the candidate has completed. */
export const completionProgress = (quizzes, completed, now = Date.now()) => {
  const opened = (quizzes || []).filter((q) => time(q.startTime) <= now);
  const done = opened.filter((q) => completed.some((a) => attemptBelongsToQuiz(a, q))).length;
  return { done, opened: opened.length, pct: opened.length ? Math.round((done / opened.length) * 100) : null };
};

/**
 * Consecutive local days with at least one completed quiz, ending today, or
 * yesterday so the streak is not shown as lost before the day is over.
 */
export const learningStreak = (completed, now = new Date()) => {
  const days = new Set(completed.map(attemptDate).filter(Boolean).map((d) => d.toDateString()));
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!days.has(day.toDateString())) day.setDate(day.getDate() - 1);
  let streak = 0;
  while (days.has(day.toDateString())) {
    streak += 1;
    day.setDate(day.getDate() - 1);
  }
  return streak;
};

/** Completed attempts oldest first, as rows for the score trend chart. */
export const scoreHistory = (completed) => completed
  .map((attempt) => ({ attempt, at: attemptDate(attempt), pct: scorePercent(attempt) }))
  .filter((row) => row.at && row.pct !== null)
  .sort((a, b) => a.at - b.at)
  .map(({ attempt, at, pct }) => ({
    id: attempt._id,
    title: attempt.quiz?.title || 'Untitled quiz',
    at,
    label: at.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }),
    avgPct: Math.round(pct * 10) / 10,
    score: attempt.score,
    totalMarks: attempt.quiz?.totalMarks,
  }));
