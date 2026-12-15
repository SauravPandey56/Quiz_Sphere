import mongoose from 'mongoose';
import Quiz from './quiz.model.js';
import ExamDeployment from './examDeployment.model.js';
import ExamSession from '../exam-sessions/examSession.model.js';
import Question from '../questions/question.model.js';
import { ServiceError } from '../../shared/errors/ServiceError.js';
import {
  buildCandidateEligibilityQuery,
  isCandidateEligible,
  getDeploymentWindowState
} from '../../shared/utils/examEligibility.js';

export const getDeploymentState = (deployment) => {
  if (deployment.status === 'ARCHIVED') return 'ARCHIVED';

  if (deployment.quiz.status && ['DRAFT', 'REVIEW'].includes(deployment.quiz.status)) {
    return deployment.quiz.status;
  }
  if (deployment.quiz.status === 'APPROVED' && !deployment.startTime) {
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

  return deployment.quiz.status || deployment.status;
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

    status: deployment.quiz.status,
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
    query = {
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
  const deployment = await ExamDeployment.findById(deploymentId);
  if (!deployment) {
    throw new ServiceError(404, 'Quiz/Deployment not found');
  }

  const quiz = await Quiz.findById(deployment.quiz);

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
  const deployment = await ExamDeployment.findById(deploymentId);
  if (!deployment) {
    throw new ServiceError(404, 'Not found');
  }

  const quiz = await Quiz.findById(deployment.quiz);
  if (quiz.examiner.toString() !== userId.toString()) {
    throw new ServiceError(403, 'Not authorized');
  }

  quiz.updatePermissionStatus = 'pending';
  quiz.updatePermissionMessage = message || 'Requesting update permission';
  await quiz.save();

  return mapToFrontendQuiz(await deployment.populate('quiz'));
};

export const handleQuizUpdatePermission = async (deploymentId, user, status) => {
  const deployment = await ExamDeployment.findById(deploymentId);
  const quiz = await Quiz.findById(deployment.quiz);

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
  const deployment = await ExamDeployment.findById(deploymentId);
  if (!deployment) {
    throw new ServiceError(404, 'Quiz not found');
  }

  const quiz = await Quiz.findById(deployment.quiz);
  if (!quiz) {
    throw new ServiceError(404, 'Quiz not found');
  }

  if (quiz.examiner.toString() !== userId.toString()) {
    throw new ServiceError(403, 'Not authorized');
  }

  if (quiz.status !== 'DRAFT') {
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

export const approveQuizDeployment = async (deploymentId, user) => {
  const deployment = await ExamDeployment.findById(deploymentId);
  const quiz = await Quiz.findById(deployment.quiz);

  if (user.role !== 'admin') {
    throw new ServiceError(403, 'Only admin can approve');
  }

  quiz.status = 'APPROVED';
  await quiz.save();

  deployment.approvedBy = user._id;
  await deployment.save();

  return mapToFrontendQuiz(await deployment.populate('quiz'));
};

export const scheduleQuizDeployment = async (deploymentId, user, { startTime, endTime }) => {
  const deployment = await ExamDeployment.findById(deploymentId).populate('quiz');

  if (user.role !== 'admin' && deployment.quiz.examiner.toString() !== user._id.toString()) {
    throw new ServiceError(403, 'Not authorized');
  }

  deployment.startTime = startTime;
  deployment.endTime = endTime;
  deployment.status = 'SCHEDULED';
  await deployment.save();

  return mapToFrontendQuiz(deployment);
};

export const postponeQuizDeployment = async (deploymentId, { startTime, endTime }) => {
  const deployment = await ExamDeployment.findById(deploymentId).populate('quiz');
  if (!deployment) {
    throw new ServiceError(404, 'Exam not found');
  }

  deployment.startTime = startTime || deployment.startTime;
  deployment.endTime = endTime || deployment.endTime;
  await deployment.save();

  return mapToFrontendQuiz(deployment);
};

export const toggleExamPause = async (deploymentId, user) => {
  const deployment = await ExamDeployment.findById(deploymentId).populate('quiz');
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
  const deployment = await ExamDeployment.findById(deploymentId).populate('quiz');
  if (user.role !== 'admin') {
    throw new ServiceError(403, 'Not authorized');
  }

  const newEndTime = new Date(new Date(deployment.endTime).getTime() + extensionMinutes * 60000);
  deployment.endTime = newEndTime;
  deployment.duration += extensionMinutes;
  await deployment.save();
  return mapToFrontendQuiz(deployment);
};

export const sendExamBroadcast = async (deploymentId, user, message) => {
  const deployment = await ExamDeployment.findById(deploymentId).populate('quiz');
  if (user.role !== 'admin') {
    throw new ServiceError(403, 'Not authorized');
  }

  deployment.broadcastMessage = message;
  await deployment.save();
  return mapToFrontendQuiz(deployment);
};

export const forceSubmitExamDeployment = async (deploymentId, user) => {
  const deployment = await ExamDeployment.findById(deploymentId).populate('quiz');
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
  const quizFilter = user.role === 'admin' ? {} : { examiner: user._id };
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
