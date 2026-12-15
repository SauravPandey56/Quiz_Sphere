import { ServiceError } from '../../shared/errors/ServiceError.js';
import { decrypt } from '../../shared/utils/encryption.js';

export const evaluateAttemptResponses = ({ responses, questions, quiz }) => {
  const questionMap = new Map(questions.map((question) => [question._id.toString(), question]));
  const submittedQuestionIds = new Set();

  let score = 0;
  let totalCorrect = 0;
  let totalIncorrect = 0;
  let totalNegativeMarks = 0;
  const processedResponses = [];

  for (const response of responses) {
    if (!response?.questionId || submittedQuestionIds.has(String(response.questionId))) {
      throw new ServiceError(400, 'Responses must contain unique question IDs');
    }
    submittedQuestionIds.add(String(response.questionId));

    const question = questionMap.get(String(response.questionId));
    if (!question) {
      throw new ServiceError(400, 'Response contains a question outside this exam');
    }

    const selectedOption = response.selectedOption === null || response.selectedOption === undefined
      ? ''
      : String(response.selectedOption);
    const correctAnswer = decrypt(question.correctAnswerEncrypted);
    const isAttempted = selectedOption !== '';
    const isCorrect = isAttempted && selectedOption === correctAnswer;
    let marksAwarded = 0;

    if (isCorrect) {
      marksAwarded = quiz.markDistributionType === 'equal'
        ? (quiz.totalMarks / Math.max(questions.length, 1))
        : question.marks;
      score += marksAwarded;
      totalCorrect += 1;
    } else if (isAttempted) {
      marksAwarded = -question.negativeMarks;
      score += marksAwarded;
      totalNegativeMarks += question.negativeMarks;
      totalIncorrect += 1;
    }

    processedResponses.push({
      question: question._id,
      selectedOption,
      isCorrect,
      marksAwarded
    });
  }

  return {
    processedResponses,
    score: Math.max(0, score),
    totalCorrect,
    totalIncorrect,
    totalNegativeMarks
  };
};
