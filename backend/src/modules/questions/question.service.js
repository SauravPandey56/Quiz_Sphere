import mongoose from 'mongoose';
import Quiz, { normalizeQuizStatus } from '../quizzes/quiz.model.js';
import ExamDeployment from '../quizzes/examDeployment.model.js';
import ExamSession from '../exam-sessions/examSession.model.js';
import Question from './question.model.js';
import { ServiceError } from '../../shared/errors/ServiceError.js';
import { encrypt } from '../../shared/utils/encryption.js';
import { isCandidateEligible, getDeploymentWindowState } from '../../shared/utils/examEligibility.js';
import { invalidateQuestionIds } from '../exam-sessions/questionIdCache.js';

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

  if (user.role === 'examiner' && normalizeQuizStatus(quiz.status) !== 'DRAFT' && quiz.updatePermissionStatus !== 'granted') {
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

// Keep in sync with frontend/src/features/exam/utils/questionValidation.js
export const MAX_OPTIONS = 6;
export const MAX_QUESTION_TEXT_LENGTH = 2000;
export const MAX_OPTION_TEXT_LENGTH = 500;

export const validateQuestionPayload = (payload, quiz) => {
  if (!payload || typeof payload !== 'object') {
    throw new ServiceError(400, 'Invalid question payload');
  }

  const normalizedText = typeof payload.text === 'string' ? payload.text.trim() : '';
  if (!normalizedText) {
    throw new ServiceError(400, 'Question text is required');
  }

  if (normalizedText.length > MAX_QUESTION_TEXT_LENGTH) {
    throw new ServiceError(
      400,
      `Question text must be at most ${MAX_QUESTION_TEXT_LENGTH} characters`
    );
  }

  if (!Array.isArray(payload.options)) {
    throw new ServiceError(400, 'Options must be an array of non-empty strings');
  }

  if (payload.options.length > MAX_OPTIONS) {
    throw new ServiceError(400, `At most ${MAX_OPTIONS} options are allowed`);
  }

  const normalizedOptions = [];
  for (const option of payload.options) {
    if (typeof option !== 'string' || !option.trim()) {
      throw new ServiceError(400, 'All options must be non-empty strings');
    }
    const trimmedOption = option.trim();
    if (trimmedOption.length > MAX_OPTION_TEXT_LENGTH) {
      throw new ServiceError(
        400,
        `Each option must be at most ${MAX_OPTION_TEXT_LENGTH} characters`
      );
    }
    normalizedOptions.push(trimmedOption);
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

// Display order: questions with a numeric `order` first (ascending), then the
// rest by creation time, then by _id. Sorted in memory so the existing
// Question.find() call shapes (and their select projections) stay unchanged.
const hasOrder = (q) => typeof q?.order === 'number' && Number.isFinite(q.order);
const toTime = (value) => {
  const t = value ? new Date(value).getTime() : NaN;
  return Number.isFinite(t) ? t : 0;
};
export const compareQuestionOrder = (a, b) => {
  const aHas = hasOrder(a);
  const bHas = hasOrder(b);
  if (aHas && bHas && a.order !== b.order) return a.order - b.order;
  if (aHas !== bHas) return aHas ? -1 : 1;
  const timeDiff = toTime(a?.createdAt) - toTime(b?.createdAt);
  if (timeDiff !== 0) return timeDiff;
  const aId = String(a?._id ?? '');
  const bId = String(b?._id ?? '');
  return aId < bId ? -1 : aId > bId ? 1 : 0;
};
export const sortQuestionsForDisplay = (questions) =>
  Array.isArray(questions) ? [...questions].sort(compareQuestionOrder) : questions;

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

  invalidateQuestionIds(quiz._id);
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
  invalidateQuestionIds(quiz._id);
  return { message: 'Question deleted' };
};

const assertValidQuestionId = (questionId) => {
  if (!mongoose.Types.ObjectId.isValid(questionId)) {
    throw new ServiceError(404, 'Question not found');
  }
};

// Writes order = index for every question whose stored order differs.
const persistOrder = async (orderedQuestions, startIndexFor = (idx) => idx) => {
  const ops = [];
  orderedQuestions.forEach((q, idx) => {
    const target = startIndexFor(idx);
    if (q.order !== target) {
      ops.push({ updateOne: { filter: { _id: q._id }, update: { $set: { order: target } } } });
    }
  });
  if (ops.length > 0) {
    await Question.bulkWrite(ops, { ordered: true });
  }
};

/**
 * Duplicates a saved question directly after the original. The copy reuses the
 * original's stored ciphertext, so its correct answer is exactly the saved one
 * (never an unsaved or stale value from the editor). The copy gets a new _id.
 */
export const duplicateQuestionForQuiz = async (quizId, questionId, user) => {
  assertValidQuestionId(questionId);

  const { quiz } = await resolveQuizContext(quizId);
  assertQuizMutableByUser(quiz, user);
  await assertNoActiveExamSessions(quiz._id);

  const ordered = sortQuestionsForDisplay(await Question.find({ quiz: quiz._id }));
  const sourceIndex = ordered.findIndex((q) => q._id.toString() === String(questionId));
  if (sourceIndex === -1) {
    throw new ServiceError(404, 'Question not found');
  }
  const source = ordered[sourceIndex];

  // Questions after the original move down one slot to make room for the copy.
  await persistOrder(ordered, (idx) => (idx <= sourceIndex ? idx : idx + 1));

  const created = await Question.create({
    quiz: quiz._id,
    text: source.text,
    options: [...source.options],
    correctAnswerEncrypted: source.correctAnswerEncrypted,
    marks: source.marks,
    negativeMarks: source.negativeMarks,
    order: sourceIndex + 1
  });

  invalidateQuestionIds(quiz._id);
  return { ...sanitizeQuestionForAuthor(created), duplicatedFrom: source._id.toString() };
};

/**
 * Persists a new display order. `questionIds` must list every question of the
 * quiz exactly once; anything else means the client's list is stale.
 */
export const reorderQuestionsForQuiz = async (quizId, user, payload) => {
  const questionIds = payload?.questionIds;
  if (!Array.isArray(questionIds) || questionIds.length === 0) {
    throw new ServiceError(400, 'questionIds must be a non-empty array');
  }
  const normalizedIds = questionIds.map((id) => String(id));
  if (normalizedIds.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
    throw new ServiceError(400, 'questionIds contains an invalid id');
  }
  if (new Set(normalizedIds).size !== normalizedIds.length) {
    throw new ServiceError(400, 'questionIds must not contain duplicates');
  }

  const { quiz } = await resolveQuizContext(quizId);
  assertQuizMutableByUser(quiz, user);
  await assertNoActiveExamSessions(quiz._id);

  const existing = await Question.find({ quiz: quiz._id });
  const byId = new Map(existing.map((q) => [q._id.toString(), q]));
  if (existing.length !== normalizedIds.length || normalizedIds.some((id) => !byId.has(id))) {
    throw new ServiceError(
      409,
      'The question list has changed since it was loaded. Please refresh and try again.'
    );
  }

  await persistOrder(normalizedIds.map((id) => byId.get(id)));
  return { message: 'Question order saved', questionIds: normalizedIds };
};

export const MAX_BULK_QUESTIONS = 100;

/**
 * Creates several questions in one request. Every entry is validated with the
 * same rules as single creation; if any entry is invalid nothing is created and
 * the response lists each failing entry by index.
 */
export const bulkCreateQuestionsForQuiz = async (quizId, user, payload) => {
  const items = payload?.questions;
  if (!Array.isArray(items) || items.length === 0) {
    throw new ServiceError(400, 'questions must be a non-empty array');
  }
  if (items.length > MAX_BULK_QUESTIONS) {
    throw new ServiceError(400, `At most ${MAX_BULK_QUESTIONS} questions can be imported at once`);
  }

  const { quiz } = await resolveQuizContext(quizId);
  assertQuizMutableByUser(quiz, user);
  await assertNoActiveExamSessions(quiz._id);

  const validated = [];
  const errors = [];
  items.forEach((item, index) => {
    try {
      validated.push(validateQuestionPayload(item, quiz));
    } catch (err) {
      if (!(err instanceof ServiceError)) throw err;
      errors.push({ index, message: err.message });
    }
  });

  if (errors.length > 0) {
    const error = new ServiceError(
      400,
      `${errors.length} of ${items.length} questions are invalid. Nothing was imported.`
    );
    error.details = errors;
    throw error;
  }

  // Appended without an explicit order: unordered questions list after ordered
  // ones by creation time, and insertMany keeps the array order in _id.
  const created = await Question.insertMany(
    validated.map((v) => ({
      quiz: quiz._id,
      text: v.text,
      options: v.options,
      correctAnswerEncrypted: encrypt(v.correctAnswer),
      marks: v.marks,
      negativeMarks: v.negativeMarks
    })),
    { ordered: true }
  );

  invalidateQuestionIds(quiz._id);
  return { count: created.length, questions: created.map(sanitizeQuestionForAuthor) };
};

export const listQuestionsForQuiz = async (quizId, user) => {
  const { quiz, deployment } = await resolveQuizContext(quizId, { populateCourse: true });

  if (user.role === 'admin') {
    return sortQuestionsForDisplay(await Question.find({ quiz: quiz._id }));
  }

  if (user.role === 'examiner') {
    const examinerId = quiz.examiner?._id || quiz.examiner;
    if (examinerId.toString() !== user._id.toString()) {
      throw new ServiceError(403, 'Not authorized to view questions for this quiz');
    }
    return sortQuestionsForDisplay(await Question.find({ quiz: quiz._id }));
  }

  if (user.role === 'candidate') {
    // E-02 follow-up: sessions started on an unapproved quiz before the fix
    // may still exist; they get no questions.
    if (quiz.status !== 'APPROVED') {
      throw new ServiceError(403, 'This exam has not been approved');
    }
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
    return sortQuestionsForDisplay(
      await Question.find({ quiz: quiz._id }).select('-correctAnswerEncrypted')
    );
  }

  throw new ServiceError(403, 'Not authorized');
};
