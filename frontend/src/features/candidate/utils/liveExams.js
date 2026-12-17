// Which live exams should prompt the candidate to start now.
//
// Quiz list items are deployments (`_id`/`deploymentId` = deployment id,
// `quizId` = quiz id). Attempts carry `deploymentId`, `quizId` and a `quiz`
// object whose `_id` is the QUIZ id. Comparing `attempt.quiz._id` with the
// list item's `_id` never matched, so finished exams kept prompting.
const sameId = (a, b) => a !== undefined && a !== null && b !== undefined && b !== null && String(a) === String(b);

export const attemptBelongsToQuiz = (attempt, quiz) => {
  if (!attempt || !quiz) return false;
  const deploymentId = quiz.deploymentId || quiz._id;
  return (
    sameId(attempt.deploymentId, deploymentId)
    || sameId(attempt.quiz?.deploymentId, deploymentId)
    || sameId(attempt.quizId, quiz.quizId)
  );
};

export const getLiveUnattemptedQuizzes = (quizzes, completedAttempts, now = Date.now()) => {
  if (!Array.isArray(quizzes)) return [];
  const attempts = Array.isArray(completedAttempts) ? completedAttempts : [];
  return quizzes.filter((q) => {
    if (!q?.isLive || !q.startTime || !q.endTime) return false;
    const start = new Date(q.startTime).getTime();
    const end = new Date(q.endTime).getTime();
    if (!(start <= now && end >= now)) return false;
    return !attempts.some((a) => attemptBelongsToQuiz(a, q));
  });
};
