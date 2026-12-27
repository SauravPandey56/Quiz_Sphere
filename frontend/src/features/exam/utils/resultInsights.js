/** Accuracy over answered questions, 0–100, or null when nothing was answered. */
export const answerAccuracy = (result) => {
  const answered = (result.totalCorrect || 0) + (result.totalIncorrect || 0);
  return answered > 0 ? Math.round((result.totalCorrect / answered) * 100) : null;
};

/** Seconds between start and submission, or null when unknown. */
export const secondsTaken = (result) => {
  const seconds = (new Date(result.endTime) - new Date(result.startTime)) / 1000;
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : null;
};

/**
 * What went well and what to work on, from this attempt's own numbers.
 * `questionCount` is null when the questions are not available any more, and
 * `averagePct` is the candidate's average over their other quizzes, or null.
 */
export const resultInsights = ({ result, quiz, scorePct, questionCount, averagePct }) => {
  const strengths = [];
  const improvements = [];
  const accuracy = answerAccuracy(result);
  const answered = (result.totalCorrect || 0) + (result.totalIncorrect || 0);
  const unanswered = questionCount ? questionCount - answered : 0;
  const taken = secondsTaken(result);
  const allowed = Number(quiz?.duration) * 60;

  // One lucky answer is not a strength: most of the quiz has to be answered.
  if (accuracy !== null && accuracy >= 75 && answered > unanswered) strengths.push(`${accuracy}% of the answers you gave were correct.`);
  if (accuracy !== null && accuracy < 50) improvements.push(`Fewer than half of your answers were correct (${accuracy}%). Go over this topic again before the next quiz.`);
  if (questionCount && unanswered === 0) strengths.push(`You answered all ${questionCount} questions.`);
  if (unanswered > 0) improvements.push(`You left ${unanswered} of ${questionCount} questions unanswered.`);
  if (result.totalNegativeMarks > 0) improvements.push(`Negative marking cost you ${result.totalNegativeMarks} ${result.totalNegativeMarks === 1 ? 'mark' : 'marks'}. Leave a question open when you are only guessing.`);
  else if (result.totalIncorrect > 0) strengths.push('You lost nothing to negative marking.');
  if (averagePct !== null && averagePct !== undefined && scorePct !== null) {
    const gap = Math.round(scorePct - averagePct);
    if (gap >= 5) strengths.push(`${gap} points above your average in other quizzes.`);
    if (gap <= -5) improvements.push(`${-gap} points below your average in other quizzes.`);
  }
  if (taken !== null && allowed > 0) {
    if (taken < allowed * 0.5 && scorePct !== null && scorePct < 60) improvements.push('You used less than half of the time. Use the rest to check your answers.');
    if (taken < allowed * 0.75 && scorePct !== null && scorePct >= 75) strengths.push('You finished with time to spare.');
  }
  return { strengths, improvements };
};
