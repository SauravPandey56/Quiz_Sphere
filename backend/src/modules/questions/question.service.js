import mongoose from 'mongoose';
import Quiz from '../quizzes/quiz.model.js';
import ExamDeployment from '../quizzes/examDeployment.model.js';
import ExamSession from '../exam-sessions/examSession.model.js';
import Question from './question.model.js';
import { ServiceError } from '../../shared/errors/ServiceError.js';
import { encrypt } from '../../shared/utils/encryption.js';
import { isCandidateEligible, getDeploymentWindowState } from '../../shared/utils/examEligibility.js';

const resolveQuizContext = async (quizId, { populateCourse = false } = {}) => {
  if (!mongoose.Types.ObjectId.isValid(quizId)) {
    throw new ServiceError(404, 'Quiz not found');
  }

  let quiz = populateCourse
    ? await Quiz.findById(quizId).populate('course')
    : await Quiz.findById(quizId);
  let deployment = null;

  if (!quiz) {
    deployment = populateCourse
      ? await ExamDeployment.findById(quizId).populate({
          path: 'quiz',
          populate: { path: 'course' }
        })
      : await ExamDeployment.findById(quizId).populate('quiz');

    if (deployment?.quiz) {
      quiz = deployment.quiz;
    }
  }

  if (!quiz) {
    throw new ServiceError(404, 'Quiz not found');
  }

  return { quiz, deployment };
};

const assertQuizMutableByUser = (quiz, user) => {
  const examinerId = quiz.examiner?._id || quiz.examiner;
  if (!examinerId || (examinerId.toString() !== user._id.toString() && user.role !== 'admin')) {
    throw new ServiceError(403, 'Not authorized');
  }

  if (user.role === 'examiner' && quiz.status !== 'DRAFT' && quiz.updatePermissionStatus !== 'granted') {
    throw new ServiceError(403, 'Quiz is locked. Request update permission from admin.');
  }
};

const assertNoActiveExamSessions = async (quizId) => {
  const deployments = await ExamDeployment.find({ quiz: quizId });
  if (!deployments || deployments.length === 0) {
    return;
  }

  const deploymentIds = deployments.map((d) => d._id);
  const activeSession = await ExamSession.findOne({
    examDeployment: { $in: deploymentIds },
    status: 'in_progress'
  });

  if (activeSession) {
    throw new ServiceError(
      409,
      'Cannot modify or delete questions while an exam session is in progress'
    );
  }
};

const validateQuestionPayload = (payload, quiz) => {
  if (!payload || typeof payload !== 'object') {
    throw new ServiceError(400, 'Invalid question payload');
  }

  const normalizedText = typeof payload.text === 'string' ? payload.text.trim() : '';
  if (!normalizedText) {
    throw new ServiceError(400, 'Question text is required');
  }

  if (!Array.isArray(payload.options)) {
    throw new ServiceError(400, 'Options must be an array of non-empty strings');
  }

  const normalizedOptions = [];
  for (const option of payload.options) {
    if (typeof option !== 'string' || !option.trim()) {
      throw new ServiceError(400, 'All options must be non-empty strings');
    }
    normalizedOptions.push(option.trim());
  }

  if (normalizedOptions.length < 2) {
    throw new ServiceError(400, 'At least two valid options are required');
  }

  if (new Set(normalizedOptions).size !== normalizedOptions.length) {
    throw new ServiceError(400, 'Options must not contain duplicates');
  }

  const normalizedCorrectAnswer =
    typeof payload.correctAnswer === 'string'
      ? payload.correctAnswer.trim()
      : payload.correctAnswer === undefined || payload.correctAnswer === null
        ? ''
        : String(payload.correctAnswer).trim();

  if (!normalizedCorrectAnswer) {
    throw new ServiceError(400, 'Correct answer is required');
  }

  if (!normalizedOptions.includes(normalizedCorrectAnswer)) {
    throw new ServiceError(400, 'Correct answer must match one of the provided options');
  }

  const rawMarks =
    quiz.markDistributionType === 'individual'
      ? payload.marks
      : payload.marks === undefined || payload.marks === null || payload.marks === ''
        ? 1
        : payload.marks;
  const parsedMarks = Number(rawMarks);
  if (!Number.isFinite(parsedMarks) || parsedMarks <= 0) {
    throw new ServiceError(400, 'Marks must be a valid positive number');
  }

  const rawNegativeMarks =
    payload.negativeMarks === undefined || payload.negativeMarks === null || payload.negativeMarks === ''
      ? 0
      : payload.negativeMarks;
  const parsedNegativeMarks = Number(rawNegativeMarks);
  if (!Number.isFinite(parsedNegativeMarks) || parsedNegativeMarks < 0) {
    throw new ServiceError(400, 'Negative marks must be a valid non-negative number');
  }

  if (parsedNegativeMarks > parsedMarks) {
    throw new ServiceError(400, 'Negative marks cannot exceed marks');
  }

  return {
    text: normalizedText,
    options: normalizedOptions,
    correctAnswer: normalizedCorrectAnswer,
    marks: quiz.markDistributionType === 'individual' ? parsedMarks : 1,
    negativeMarks: parsedNegativeMarks
  };
};

const sanitizeQuestionForAuthor = (questionDoc) => {
  const plain = typeof questionDoc?.toObject === 'function' ? questionDoc.toObject() : { ...questionDoc };
  delete plain.correctAnswerEncrypted;
  return plain;
};

export const createQuestionForQuiz = async (quizId, user, payload) => {
  const { quiz } = await resolveQuizContext(quizId);
  assertQuizMutableByUser(quiz, user);
  await assertNoActiveExamSessions(quiz._id);

  const validated = validateQuestionPayload(payload, quiz);
  const correctAnswerEncrypted = encrypt(validated.correctAnswer);

  const created = await Question.create({
    quiz: quiz._id,
    text: validated.text,
    options: validated.options,
    correctAnswerEncrypted,
    marks: validated.marks,
    negativeMarks: validated.negativeMarks
  });

  return sanitizeQuestionForAuthor(created);
};

export const updateQuestionForQuiz = async (quizId, questionId, user, payload) => {
  if (!mongoose.Types.ObjectId.isValid(questionId)) {
    throw new ServiceError(404, 'Question not found');
  }

  const { quiz } = await resolveQuizContext(quizId);
  assertQuizMutableByUser(quiz, user);
  await assertNoActiveExamSessions(quiz._id);

  const question = await Question.findOne({ _id: questionId, quiz: quiz._id });
  if (!question) {
    throw new ServiceError(404, 'Question not found');
  }

  const validated = validateQuestionPayload(payload, quiz);
  question.text = validated.text;
  question.options = validated.options;
  question.correctAnswerEncrypted = encrypt(validated.correctAnswer);
  question.marks = validated.marks;
  question.negativeMarks = validated.negativeMarks;

  await question.save();
  return sanitizeQuestionForAuthor(question);
};

export const deleteQuestionForQuiz = async (quizId, questionId, user) => {
  if (!mongoose.Types.ObjectId.isValid(questionId)) {
    throw new ServiceError(404, 'Question not found');
  }

  const { quiz } = await resolveQuizContext(quizId);
  assertQuizMutableByUser(quiz, user);
  await assertNoActiveExamSessions(quiz._id);

  const question = await Question.findOne({ _id: questionId, quiz: quiz._id });
  if (!question) {
    throw new ServiceError(404, 'Question not found');
  }

  await Question.deleteOne({ _id: question._id });
  return { message: 'Question deleted' };
};

export const listQuestionsForQuiz = async (quizId, user) => {
  const { quiz, deployment } = await resolveQuizContext(quizId, { populateCourse: true });

  if (user.role === 'admin') {
    return Question.find({ quiz: quiz._id });
  }

  if (user.role === 'examiner') {
    const examinerId = quiz.examiner?._id || quiz.examiner;
    if (examinerId.toString() !== user._id.toString()) {
      throw new ServiceError(403, 'Not authorized to view questions for this quiz');
    }
    return Question.find({ quiz: quiz._id });
  }

  if (user.role === 'candidate') {
    const deployments = deployment
      ? [deployment]
      : await ExamDeployment.find({ quiz: quiz._id }).populate({
          path: 'quiz',
          populate: { path: 'course' }
        });

    if (!deployments.length) {
      throw new ServiceError(403, 'No deployments found for this exam');
    }

    const deploymentIds = deployments.map((d) => d._id);

    const activeSession = await ExamSession.findOne({
      candidate: user._id,
      examDeployment: { $in: deploymentIds },
      status: 'in_progress'
    });

    if (!activeSession) {
      throw new ServiceError(403, 'No active in-progress exam session found');
    }

    const sessionDeployment = deployments.find(
      (d) => d._id.toString() === activeSession.examDeployment.toString()
    );

    if (!sessionDeployment) {
      throw new ServiceError(403, 'Deployment not found for active session');
    }

    if (!isCandidateEligible(sessionDeployment, user)) {
      throw new ServiceError(403, 'You are not eligible for this exam');
    }

    const windowState = getDeploymentWindowState(sessionDeployment);
    if (windowState !== 'LIVE' || sessionDeployment.isPaused || !sessionDeployment.quiz?.isActive) {
      throw new ServiceError(403, 'Exam is not currently live');
    }

    // Never expose correct answers to candidates
    return Question.find({ quiz: quiz._id }).select('-correctAnswerEncrypted');
  }

  throw new ServiceError(403, 'Not authorized');
};
