import mongoose from 'mongoose';
import Quiz, { normalizeQuizStatus } from './quiz.model.js';
import ExamDeployment from './examDeployment.model.js';
import ExamSession from '../exam-sessions/examSession.model.js';
import Question from '../questions/question.model.js';
import { validateQuestionPayload } from '../questions/question.service.js';
import { decrypt } from '../../shared/utils/encryption.js';
import { ServiceError } from '../../shared/errors/ServiceError.js';
import {
  buildCandidateEligibilityQuery,
  isCandidateEligible,
  getDeploymentWindowState
} from '../../shared/utils/examEligibility.js';

// Loads a deployment (optionally with its quiz) or throws 404. Malformed ids
// surface as a Mongoose CastError, which the controllers map to 400.
const findDeploymentOr404 = async (deploymentId, { populateQuiz = false } = {}) => {
  const query = ExamDeployment.findById(deploymentId);
  const deployment = populateQuiz ? await query.populate('quiz') : await query;
  if (!deployment || (populateQuiz && !deployment.quiz)) {
    throw new ServiceError(404, 'Exam not found');
  }
  return deployment;
};

// Rejects unparseable dates and an end that is not after the start.
const assertValidTimeRange = (startTime, endTime) => {
  const start = startTime ? new Date(startTime).getTime() : null;
  const end = endTime ? new Date(endTime).getTime() : null;
  if ((startTime && !Number.isFinite(start)) || (endTime && !Number.isFinite(end))) {
    throw new ServiceError(400, 'Invalid start or end time');
  }
  if (start !== null && end !== null && end <= start) {
    throw new ServiceError(400, 'End time must be after the start time');
  }
};

const findQuizOr404 = async (quizId) => {
  const quiz = await Quiz.findById(quizId);
  if (!quiz) {
    throw new ServiceError(404, 'Quiz not found');
  }
  return quiz;
};

export const getDeploymentState = (deployment) => {
  if (deployment.status === 'ARCHIVED') return 'ARCHIVED';

  // Legacy quizzes with no/unknown status read as DRAFT (never as live).
  const quizStatus = normalizeQuizStatus(deployment.quiz.status);
  if (['DRAFT', 'REVIEW'].includes(quizStatus)) {
    return quizStatus;
  }
  if (quizStatus === 'APPROVED' && !deployment.startTime) {
    return 'APPROVED';
  }

  const now = Date.now();
  const startTime = new Date(deployment.startTime).getTime();
  const endTime = deployment.endTime
    ? new Date(deployment.endTime).getTime()
    : startTime + (deployment.duration * 60 * 1000);

  if (now >= endTime || deployment.status === 'COMPLETED') return 'COMPLETED';
  if (now >= startTime && now <= endTime) return 'LIVE';
  if (now >= startTime - 10 * 60 * 1000 && now < startTime) return 'UPCOMING';
  if (now >= startTime - 60 * 60 * 1000 && now < startTime - 10 * 60 * 1000) return 'SCHEDULED';

  return quizStatus || deployment.status;
};

export const mapToFrontendQuiz = (deployment) => {
  const startTime = deployment.startTime ? new Date(deployment.startTime).getTime() : null;
  const endTime = deployment.endTime
    ? new Date(deployment.endTime).getTime()
    : (startTime ? startTime + (deployment.duration * 60 * 1000) : null);

  const deploymentState = getDeploymentState(deployment);

  return {
    _id: deployment._id,
    deploymentId: deployment._id,
    quizId: deployment.quiz._id,
    title: deployment.quiz.title,
    description: deployment.quiz.description,
    course: deployment.quiz.course,
    examiner: deployment.quiz.examiner,
    totalMarks: deployment.quiz.totalMarks,
    markDistributionType: deployment.quiz.markDistributionType,
    isActive: deployment.quiz.isActive,
    updatePermissionStatus: deployment.quiz.updatePermissionStatus,
    updatePermissionMessage: deployment.quiz.updatePermissionMessage,

    duration: deployment.duration,
    startTime: deployment.startTime,
    endTime: endTime ? new Date(endTime).toISOString() : null,
    allowRetake: deployment.allowRetake,
    isPaused: deployment.isPaused,
    broadcastMessage: deployment.broadcastMessage,
    universityCampus: deployment.universityCampus,
    branch: deployment.branch,
    semester: deployment.semester,
    section: deployment.section,
    approvedBy: deployment.approvedBy,

    // Normalized so legacy quizzes get the normal "Submit for Review" path.
    status: normalizeQuizStatus(deployment.quiz.status),
    state: deploymentState,
    isLive: deploymentState === 'LIVE',
    isCompleted: deploymentState === 'COMPLETED'
  };
};

export const listQuizzesForUser = async (user, { page: rawPage, limit: rawLimit } = {}) => {
  let query = {};
  if (user.role === 'examiner') {
    query = { createdBy: user._id };
  } else if (user.role === 'candidate') {
    const oneHourFromNow = new Date(Date.now() + 60 * 60 * 1000);
    // E-02: candidates only ever see quizzes that completed the approval
    // workflow. Filtered in the query so paging counts stay correct.
    const approvedQuizIds = await Quiz.find({ status: 'APPROVED', isActive: true }).distinct('_id');
    query = {
      quiz: { $in: approvedQuizIds },
      status: { $in: ['SCHEDULED', 'UPCOMING', 'LIVE'] },
      startTime: { $lte: oneHourFromNow },
      ...buildCandidateEligibilityQuery(user)
    };
  }

  const page = Number(rawPage) || 1;
  const limit = Number(rawLimit) || 10;
  const skip = (page - 1) * limit;

  const deployments = await ExamDeployment.find(query)
    .populate({
      path: 'quiz',
      populate: [
        { path: 'course', select: 'name' },
        { path: 'examiner', select: 'name' }
      ]
    })
    .skip(skip)
    .limit(limit)
    .lean();

  let filteredDeployments = deployments;
  if (user.role === 'candidate') {
    filteredDeployments = deployments.filter((dep) => (
      dep.quiz
      && dep.quiz.isActive
      && dep.quiz.status === 'APPROVED'
      && (!dep.quiz.course || String(dep.quiz.course._id || dep.quiz.course) === String(user.course))
    ));
  }

  const formattedQuizzes = filteredDeployments.map(mapToFrontendQuiz);
  const total = await ExamDeployment.countDocuments(query);

  return { quizzes: formattedQuizzes, page, pages: Math.ceil(total / limit), total };
};

export const getQuizDetailsById = async (id, user) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ServiceError(404, 'Exam not found');
  }

  let deployment = await ExamDeployment.findById(id)
    .populate({
      path: 'quiz',
      populate: [
        { path: 'course', select: 'name' },
        { path: 'examiner', select: 'name' }
      ]
    })
    .lean();

  if (!deployment) {
    deployment = await ExamDeployment.findOne({ quiz: id })
      .populate({
        path: 'quiz',
        populate: [
          { path: 'course', select: 'name' },
          { path: 'examiner', select: 'name' }
        ]
      })
      .lean();
  }

  if (!deployment || !deployment.quiz) {
    throw new ServiceError(404, 'Exam not found');
  }

  if (user.role === 'admin') {
    return mapToFrontendQuiz(deployment);
  }

  if (user.role === 'examiner') {
    const examinerId = deployment.quiz.examiner?._id || deployment.quiz.examiner;
    if (examinerId.toString() !== user._id.toString()) {
      throw new ServiceError(403, 'Not authorized to access this exam');
    }
    return mapToFrontendQuiz(deployment);
  }

  if (user.role === 'candidate') {
    // E-02: unapproved quizzes are never exposed to candidates (404, so their
    // existence is not revealed either).
    if (deployment.quiz.status !== 'APPROVED') {
      throw new ServiceError(404, 'Exam not found');
    }

    if (!isCandidateEligible(deployment, user)) {
      throw new ServiceError(403, 'You are not eligible for this exam');
    }

    const windowState = getDeploymentWindowState(deployment);
    if (windowState !== 'LIVE' || deployment.isPaused || !deployment.quiz.isActive) {
      throw new ServiceError(403, 'Exam is not currently accessible');
    }

    return mapToFrontendQuiz(deployment);
  }

  throw new ServiceError(403, 'Not authorized');
};

export const createQuizWithDeployment = async (userId, payload) => {
  const {
    title,
    description,
    course,
    duration,
    totalMarks,
    markDistributionType,
    allowRetake,
    startTime,
    endTime,
    universityCampus,
    branch,
    semester,
    section
  } = payload;

  const quiz = await Quiz.create({
    title,
    description,
    course,
    examiner: userId,
    totalMarks,
    markDistributionType
  });

  const deployment = await ExamDeployment.create({
    quiz: quiz._id,
    createdBy: userId,
    duration,
    allowRetake,
    startTime,
    endTime,
    universityCampus,
    branch,
    semester,
    section,
    status: 'SCHEDULED'
  });

  const populatedDeployment = await ExamDeployment.findById(deployment._id).populate('quiz');
  return mapToFrontendQuiz(populatedDeployment);
};

export const updateQuizAndDeployment = async (deploymentId, user, payload) => {
  const deployment = await findDeploymentOr404(deploymentId);
  if (!deployment) {
    throw new ServiceError(404, 'Quiz/Deployment not found');
  }

  const quiz = await findQuizOr404(deployment.quiz);

  if (quiz.examiner.toString() !== user._id.toString() && user.role !== 'admin') {
    throw new ServiceError(403, 'Not authorized');
  }

  if (user.role === 'examiner' && quiz.updatePermissionStatus !== 'granted') {
    throw new ServiceError(403, 'Quiz is locked. Request update permission from admin.');
  }

  if (user.role === 'examiner') {
    quiz.updatePermissionStatus = 'none';
    quiz.updatePermissionMessage = '';
  }

  if (payload.title) quiz.title = payload.title;
  if (payload.description !== undefined) quiz.description = payload.description;
  if (payload.totalMarks) quiz.totalMarks = payload.totalMarks;
  if (payload.markDistributionType) quiz.markDistributionType = payload.markDistributionType;
  if (payload.course) quiz.course = payload.course;
  await quiz.save();

  if (payload.duration) deployment.duration = payload.duration;
  if (payload.startTime) deployment.startTime = payload.startTime;
  if (payload.endTime) deployment.endTime = payload.endTime;
  if (payload.allowRetake !== undefined) deployment.allowRetake = payload.allowRetake;
  if (payload.universityCampus !== undefined) deployment.universityCampus = payload.universityCampus;
  if (payload.branch !== undefined) deployment.branch = payload.branch;
  if (payload.semester !== undefined) deployment.semester = payload.semester;
  if (payload.section !== undefined) deployment.section = payload.section;
  await deployment.save();

  const updated = await ExamDeployment.findById(deployment._id).populate('quiz');
  return mapToFrontendQuiz(updated);
};

export const requestQuizUpdatePermission = async (deploymentId, userId, message) => {
  const deployment = await findDeploymentOr404(deploymentId);
  if (!deployment) {
    throw new ServiceError(404, 'Not found');
  }

  const quiz = await findQuizOr404(deployment.quiz);
  if (quiz.examiner.toString() !== userId.toString()) {
    throw new ServiceError(403, 'Not authorized');
  }

  quiz.updatePermissionStatus = 'pending';
  quiz.updatePermissionMessage = message || 'Requesting update permission';
  await quiz.save();

  return mapToFrontendQuiz(await deployment.populate('quiz'));
};

export const handleQuizUpdatePermission = async (deploymentId, user, status) => {
  const deployment = await findDeploymentOr404(deploymentId);
  const quiz = await findQuizOr404(deployment.quiz);

  if (user.role !== 'admin') {
    throw new ServiceError(403, 'Only admin can grant permission');
  }

  quiz.updatePermissionStatus = status;
  if (status === 'granted') {
    quiz.lastUpdatePermittedBy = user._id;
  } else {
    quiz.updatePermissionMessage = '';
  }

  await quiz.save();
  return mapToFrontendQuiz(await deployment.populate('quiz'));
};

export const submitQuizForReview = async (deploymentId, userId) => {
  const deployment = await findDeploymentOr404(deploymentId);
  if (!deployment) {
    throw new ServiceError(404, 'Quiz not found');
  }

  const quiz = await findQuizOr404(deployment.quiz);
  if (!quiz) {
    throw new ServiceError(404, 'Quiz not found');
  }

  if (quiz.examiner.toString() !== userId.toString()) {
    throw new ServiceError(403, 'Not authorized');
  }

  if (normalizeQuizStatus(quiz.status) !== 'DRAFT') {
    throw new ServiceError(400, 'Only draft quizzes can be submitted for review');
  }

  const questionCount = await Question.countDocuments({ quiz: quiz._id });
  if (questionCount < 1) {
    throw new ServiceError(400, 'Cannot submit a quiz with zero questions for review');
  }

  quiz.status = 'REVIEW';
  await quiz.save();
  return mapToFrontendQuiz(await deployment.populate('quiz'));
};

// E-06: approval is the last gate before candidates can see an exam, so it
// re-validates the quiz on the server instead of trusting earlier steps.
const assertQuizApprovable = async (quiz, deployment) => {
  if (quiz.status !== 'REVIEW') {
    throw new ServiceError(400, `Only quizzes submitted for review can be approved (current status: ${quiz.status || 'DRAFT'})`);
  }
  if (!quiz.isActive) {
    throw new ServiceError(400, 'Inactive quizzes cannot be approved');
  }

  const questions = await Question.find({ quiz: quiz._id });
  if (questions.length < 1) {
    throw new ServiceError(400, 'Cannot approve a quiz with zero questions');
  }
  questions.forEach((question, index) => {
    let correctAnswer = '';
    try {
      correctAnswer = decrypt(question.correctAnswerEncrypted);
    } catch {
      correctAnswer = '';
    }
    try {
      // Same rules as question create/update (options, correct answer, marks).
      validateQuestionPayload({
        text: question.text,
        options: question.options,
        correctAnswer,
        marks: question.marks,
        negativeMarks: question.negativeMarks
      }, quiz);
    } catch (error) {
      throw new ServiceError(400, `Question ${index + 1} is invalid: ${error.message}`);
    }
  });

  if (!(Number(quiz.totalMarks) > 0)) {
    throw new ServiceError(400, 'Quiz total marks must be greater than zero');
  }
  if (!(Number(deployment.duration) > 0)) {
    throw new ServiceError(400, 'Exam duration must be greater than zero');
  }
  if (deployment.startTime && deployment.endTime) {
    assertValidTimeRange(deployment.startTime, deployment.endTime);
  }
  const windowEnd = deployment.endTime
    ? new Date(deployment.endTime).getTime()
    : deployment.startTime
      ? new Date(deployment.startTime).getTime() + deployment.duration * 60000
      : null;
  if (windowEnd !== null && windowEnd <= Date.now()) {
    throw new ServiceError(400, 'The exam window has already ended; reschedule it before approving');
  }
};

export const approveQuizDeployment = async (deploymentId, user) => {
  const deployment = await findDeploymentOr404(deploymentId);
  const quiz = await findQuizOr404(deployment.quiz);

  if (user.role !== 'admin') {
    throw new ServiceError(403, 'Only admin can approve');
  }

  await assertQuizApprovable(quiz, deployment);

  quiz.status = 'APPROVED';
  await quiz.save();

  deployment.approvedBy = user._id;
  await deployment.save();

  return mapToFrontendQuiz(await deployment.populate('quiz'));
};

export const scheduleQuizDeployment = async (deploymentId, user, { startTime, endTime } = {}) => {
  assertValidTimeRange(startTime, endTime);
  const deployment = await findDeploymentOr404(deploymentId, { populateQuiz: true });

  if (user.role !== 'admin' && deployment.quiz.examiner.toString() !== user._id.toString()) {
    throw new ServiceError(403, 'Not authorized');
  }

  deployment.startTime = startTime;
  deployment.endTime = endTime;
  deployment.status = 'SCHEDULED';
  await deployment.save();

  return mapToFrontendQuiz(deployment);
};

export const postponeQuizDeployment = async (deploymentId, { startTime, endTime } = {}) => {
  const deployment = await findDeploymentOr404(deploymentId, { populateQuiz: true });
  if (!deployment) {
    throw new ServiceError(404, 'Exam not found');
  }

  assertValidTimeRange(startTime || deployment.startTime, endTime || deployment.endTime);
  deployment.startTime = startTime || deployment.startTime;
  deployment.endTime = endTime || deployment.endTime;
  await deployment.save();

  return mapToFrontendQuiz(deployment);
};

export const toggleExamPause = async (deploymentId, user) => {
  const deployment = await findDeploymentOr404(deploymentId, { populateQuiz: true });
  if (user.role !== 'admin') {
    throw new ServiceError(403, 'Not authorized');
  }

  deployment.isPaused = !deployment.isPaused;
  await deployment.save();
  return {
    message: `Quiz ${deployment.isPaused ? 'paused' : 'resumed'} successfully`,
    quiz: mapToFrontendQuiz(deployment)
  };
};

export const extendExamDuration = async (deploymentId, user, extensionMinutes) => {
  const deployment = await findDeploymentOr404(deploymentId, { populateQuiz: true });
  if (user.role !== 'admin') {
    throw new ServiceError(403, 'Not authorized');
  }

  // Coerce once: a string such as '5' used to be concatenated onto duration.
  const minutes = Number(extensionMinutes);
  if (!Number.isFinite(minutes) || minutes <= 0) {
    throw new ServiceError(400, 'extensionMinutes must be a positive number');
  }

  const currentEnd = deployment.endTime
    ? new Date(deployment.endTime).getTime()
    : deployment.startTime
      ? new Date(deployment.startTime).getTime() + deployment.duration * 60000
      : null;
  if (currentEnd === null) {
    throw new ServiceError(400, 'Exam is not scheduled yet');
  }

  deployment.endTime = new Date(currentEnd + minutes * 60000);
  deployment.duration += minutes;
  await deployment.save();
  return mapToFrontendQuiz(deployment);
};

export const sendExamBroadcast = async (deploymentId, user, message) => {
  const deployment = await findDeploymentOr404(deploymentId, { populateQuiz: true });
  if (user.role !== 'admin') {
    throw new ServiceError(403, 'Not authorized');
  }

  deployment.broadcastMessage = message;
  await deployment.save();
  return mapToFrontendQuiz(deployment);
};

export const forceSubmitExamDeployment = async (deploymentId, user) => {
  const deployment = await findDeploymentOr404(deploymentId, { populateQuiz: true });
  if (user.role !== 'admin') {
    throw new ServiceError(403, 'Not authorized');
  }

  deployment.status = 'COMPLETED';
  deployment.endTime = Date.now();
  await deployment.save();
  return mapToFrontendQuiz(deployment);
};

export const deleteQuizCascade = async (deploymentId, user) => {
  const deployment = await ExamDeployment.findById(deploymentId).populate('quiz');
  if (!deployment) {
    throw new ServiceError(404, 'Not found');
  }
  if (user.role !== 'admin' && deployment.quiz?.examiner?.toString() !== user._id.toString()) {
    throw new ServiceError(403, 'Not authorized');
  }

  const quizId = deployment.quiz?._id || deployment.quiz;
  await deployment.deleteOne();
  if (quizId) {
    await Quiz.findByIdAndDelete(quizId);
    await Question.deleteMany({ quiz: quizId });
  }
};

export const computeExaminerStats = async (user) => {
  // Only approved quizzes count: attempts that were possible on unapproved
  // quizzes before the E-02 fix must not skew the statistics.
  const quizFilter = user.role === 'admin' ? { status: 'APPROVED' } : { examiner: user._id, status: 'APPROVED' };
  const ownedQuizzes = await Quiz.find(quizFilter).select('_id totalMarks').lean();

  if (ownedQuizzes.length === 0) {
    return { totalStudents: 0, totalAttempts: 0, avgScore: '0%' };
  }

  const quizTotalMarks = new Map(
    ownedQuizzes.map((q) => [q._id.toString(), Number(q.totalMarks) || 0])
  );
  const quizIds = ownedQuizzes.map((q) => q._id);

  const deployments = await ExamDeployment.find({ quiz: { $in: quizIds } })
    .select('_id quiz')
    .lean();

  if (deployments.length === 0) {
    return { totalStudents: 0, totalAttempts: 0, avgScore: '0%' };
  }

  const deploymentQuizMap = new Map(
    deployments.map((d) => [d._id.toString(), d.quiz.toString()])
  );
  const deploymentIds = deployments.map((d) => d._id);

  const sessions = await ExamSession.find({
    examDeployment: { $in: deploymentIds },
    status: { $in: ['submitted', 'auto_submitted'] }
  })
    .select('candidate score examDeployment')
    .lean();

  const uniqueCandidates = new Set();
  let pctSum = 0;
  let pctCount = 0;

  for (const s of sessions) {
    if (s.candidate) uniqueCandidates.add(s.candidate.toString());
    const qId = deploymentQuizMap.get(s.examDeployment?.toString());
    const maxMarks = qId ? quizTotalMarks.get(qId) : 0;
    if (maxMarks > 0) {
      pctSum += ((Number(s.score) || 0) / maxMarks) * 100;
      pctCount += 1;
    }
  }

  const avgScore = pctCount > 0 ? `${Math.round(pctSum / pctCount)}%` : '0%';
  return {
    totalStudents: uniqueCandidates.size,
    totalAttempts: sessions.length,
    avgScore
  };
};
