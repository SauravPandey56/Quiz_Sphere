import Quiz from '../quizzes/quiz.model.js';
import ExamDeployment from '../quizzes/examDeployment.model.js';

// Deployments whose quiz completed the approval workflow. Leaderboard and
// analytics only count attempts on these, so attempts that were possible on
// unapproved quizzes before the E-02 fix do not skew rankings or averages.
// The attempts themselves are kept: candidates, examiners and admins still see
// them in attempt lists and details.
export const findApprovedDeploymentIds = async (quizFilter = {}) => {
  const quizIds = await Quiz.find({ ...quizFilter, status: 'APPROVED' }).distinct('_id');
  if (quizIds.length === 0) return [];
  return ExamDeployment.find({ quiz: { $in: quizIds } }).distinct('_id');
};
