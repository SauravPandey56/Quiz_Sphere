import mongoose from 'mongoose';
import ExamDeployment from '../quizzes/examDeployment.model.js';
import ExamSession from './examSession.model.js';
import Question from '../questions/question.model.js';
import { ServiceError } from '../../shared/errors/ServiceError.js';
import { evaluateAttemptResponses } from './scoring.service.js';
import { getDeploymentWindowState, isCandidateEligible } from '../../shared/utils/examEligibility.js';

const getDeploymentWithQuiz = (deploymentId) => ExamDeployment.findById(deploymentId).populate({
  path: 'quiz',
  populate: { path: 'course', select: 'name' }
});

const isSessionExpired = (session, deployment) => {
  const now = Date.now();
  const sessionDeadline = new Date(session.startTime).getTime() + (deployment.duration * 60 * 1000);
  const deploymentDeadline = deployment.endTime ? new Date(deployment.endTime).getTime() : null;
  return now > sessionDeadline || Boolean(deploymentDeadline && now > deploymentDeadline);
};

export const startExamAttempt = async (deploymentId, user) => {
  if (!deploymentId) {
    throw new ServiceError(400, 'deploymentId is required');
  }

  const deployment = await getDeploymentWithQuiz(deploymentId);
  if (!deployment || !deployment.quiz?.isActive) {
    throw new ServiceError(404, 'Exam not found or inactive');
  }

  if (!isCandidateEligible(deployment, user)) {
    throw new ServiceError(403, 'You are not eligible for this exam');
  }

  const windowState = getDeploymentWindowState(deployment);
  if (windowState !== 'LIVE') {
    throw new ServiceError(400, `Exam is currently ${windowState.toLowerCase()}`);
  }

  const attemptCount = await ExamSession.countDocuments({
    candidate: user._id,
    examDeployment: deployment._id
  });
  const maxAttempts = deployment.maxAttempts || (deployment.allowRetake ? 2 : 1);
  if (attemptCount >= maxAttempts) {
    throw new ServiceError(400, 'Maximum attempts reached for this exam');
  }

  const activeSession = await ExamSession.findOne({
    candidate: user._id,
    examDeployment: deployment._id,
    status: 'in_progress'
  });
  if (activeSession) {
    return { statusCode: 409, data: activeSession };
  }

  let session;
  try {
    session = await ExamSession.create({
      candidate: user._id,
      examDeployment: deployment._id,
      status: 'in_progress'
    });
  } catch (createErr) {
    // NEW-DATA-01: Duplicate-key error from the partial unique index means
    // a concurrent request already created an in-progress session.
    if (createErr.code === 11000) {
      const existing = await ExamSession.findOne({
        candidate: user._id,
        examDeployment: deployment._id,
        status: 'in_progress'
      });
      if (existing) {
        return { statusCode: 409, data: existing };
      }
      throw new ServiceError(409, 'Exam session already in progress. Please refresh the page.');
    }
    throw createErr;
  }

  return {
    statusCode: 201,
    data: {
      ...session.toObject(),
      deploymentId: deployment._id,
      quizId: deployment.quiz._id
    }
  };
};

export const submitExamAttempt = async (attemptId, user, responses) => {
  if (!Array.isArray(responses)) {
    throw new ServiceError(400, 'responses must be an array');
  }

  const session = await ExamSession.findById(attemptId);
  if (!session || ['submitted', 'auto_submitted'].includes(session.status)) {
    throw new ServiceError(400, 'Attempt not found or already completed');
  }
  if (session.candidate.toString() !== user._id.toString()) {
    throw new ServiceError(403, 'Not authorized');
  }

  const deployment = await getDeploymentWithQuiz(session.examDeployment);
  if (!deployment?.quiz) {
    throw new ServiceError(404, 'Exam not found');
  }

  const questions = await Question.find({ quiz: deployment.quiz._id });
  const isLate = isSessionExpired(session, deployment);

  const evaluation = evaluateAttemptResponses({
    responses,
    questions,
    quiz: deployment.quiz
  });

  session.responses = evaluation.processedResponses;
  session.score = evaluation.score;
  session.totalCorrect = evaluation.totalCorrect;
  session.totalIncorrect = evaluation.totalIncorrect;
  session.totalNegativeMarks = evaluation.totalNegativeMarks;
  session.status = isLate ? 'auto_submitted' : 'submitted';
  session.endTime = new Date();
  await session.save();

  return session;
};

export const listAttemptsForUser = async (user) => {
  const query = user.role === 'candidate' ? { candidate: user._id } : {};
  const sessions = await ExamSession.find(query)
    .populate({
      path: 'examDeployment',
      populate: { path: 'quiz', select: 'title totalMarks course duration' }
    })
    .populate('candidate', 'name email');

  return sessions.map((session) => {
    const raw = session.toObject();
    const deployment = raw.examDeployment;
    const quiz = deployment?.quiz;
    if (deployment && quiz) {
      raw.deploymentId = deployment._id;
      raw.quizId = quiz._id;
      raw.quiz = {
        ...quiz,
        startTime: deployment.startTime,
        duration: deployment.duration,
        deploymentId: deployment._id,
        quizId: quiz._id,
        isPaused: deployment.isPaused
      };
      delete raw.examDeployment;
    }
    raw.sessionStatus = raw.status;
    if (raw.status === 'submitted' || raw.status === 'auto_submitted') raw.status = 'completed';
    if (raw.status === 'in_progress') raw.status = 'in-progress';
    return raw;
  });
};

export const listLeaderboardEntries = async () => {
  const sessions = await ExamSession.find({ status: { $in: ['submitted', 'auto_submitted'] } })
    .populate({ path: 'examDeployment', populate: { path: 'quiz', select: 'title course' } })
    .populate('candidate', 'name universityCampus branch semester section')
    .sort({ score: -1, endTime: 1 })
    .limit(100);

  return sessions
    .filter((session) => session.candidate && session.examDeployment?.quiz)
    .map((session) => ({
      _id: session._id,
      score: session.score,
      quizTitle: session.examDeployment.quiz.title,
      candidateName: session.candidate.name,
      campus: session.candidate.universityCampus || 'Standard',
      branch: session.candidate.branch || 'General',
      semester: session.candidate.semester || 'N/A'
    }));
};

export const getAttemptDetailsById = async (attemptId, user) => {
  if (!mongoose.Types.ObjectId.isValid(attemptId)) {
    throw new ServiceError(404, 'Attempt not found');
  }

  const session = await ExamSession.findById(attemptId)
    .populate({
      path: 'examDeployment',
      populate: {
        path: 'quiz',
        select: 'title description totalMarks course duration markDistributionType isActive status examiner'
      }
    })
    .populate('candidate', 'name email');

  if (!session || !session.examDeployment?.quiz) {
    throw new ServiceError(404, 'Attempt not found');
  }

  const candidateId = session.candidate?._id || session.candidate;
  const examinerId = session.examDeployment.quiz?.examiner?._id || session.examDeployment.quiz?.examiner;

  const isAdmin = user.role === 'admin';
  const isOwnerExaminer = user.role === 'examiner' && examinerId && examinerId.toString() === user._id.toString();
  const isCandidateOwner = user.role === 'candidate' && candidateId && candidateId.toString() === user._id.toString();

  if (!isAdmin && !isOwnerExaminer && !isCandidateOwner) {
    throw new ServiceError(403, 'Not authorized to access this attempt');
  }

  const raw = session.toObject();
  const deployment = raw.examDeployment;
  const quiz = deployment?.quiz;

  if (deployment && quiz) {
    raw.deploymentId = deployment._id;
    raw.quizId = quiz._id;
    raw.quiz = {
      ...quiz,
      startTime: deployment.startTime,
      duration: deployment.duration,
      deploymentId: deployment._id,
      quizId: quiz._id,
      isPaused: deployment.isPaused,
      broadcastMessage: deployment.broadcastMessage || '',
      universityCampus: deployment.universityCampus,
      branch: deployment.branch,
      semester: deployment.semester,
      section: deployment.section
    };
    delete raw.examDeployment;
  }

  raw.sessionStatus = raw.status;
  if (raw.status === 'submitted' || raw.status === 'auto_submitted') raw.status = 'completed';
  if (raw.status === 'in_progress') raw.status = 'in-progress';

  // Never expose evaluation internals to candidate during active attempt
  if (user.role === 'candidate' && (raw.sessionStatus === 'in_progress' || raw.status === 'in-progress')) {
    if (raw.responses) {
      raw.responses = raw.responses.map((r) => ({
        question: r.question,
        selectedOption: r.selectedOption
      }));
    }
  }

  return raw;
};

export const saveAttemptProgressSnapshot = async (attemptId, user, { responses, clientSeq }) => {
  if (!mongoose.Types.ObjectId.isValid(attemptId)) {
    throw new ServiceError(404, 'Attempt not found');
  }

  const session = await ExamSession.findById(attemptId);
  if (!session) {
    throw new ServiceError(404, 'Attempt not found');
  }

  const candidateId = session.candidate?._id || session.candidate;
  if (candidateId.toString() !== user._id.toString()) {
    throw new ServiceError(403, 'Not authorized to modify this attempt');
  }

  if (session.status !== 'in_progress') {
    throw new ServiceError(400, 'Attempt is not in progress or has already been submitted');
  }

  const deployment = await getDeploymentWithQuiz(session.examDeployment);
  if (!deployment?.quiz) {
    throw new ServiceError(404, 'Exam deployment not found');
  }

  if (isSessionExpired(session, deployment)) {
    throw new ServiceError(400, 'Exam time has expired');
  }

  if (typeof clientSeq !== 'number' || !Number.isInteger(clientSeq) || clientSeq < 1) {
    throw new ServiceError(400, 'clientSeq must be a positive integer');
  }

  if (!Array.isArray(responses)) {
    throw new ServiceError(400, 'responses must be an array');
  }

  const questions = await Question.find({ quiz: deployment.quiz._id }).select('_id');
  const validQuestionMap = new Set(questions.map((q) => q._id.toString()));
  const seenQuestionIds = new Set();
  const sanitizedResponses = [];

  for (const r of responses) {
    if (!r || typeof r !== 'object') {
      throw new ServiceError(400, 'Each response entry must be an object');
    }
    const qId = String(r.questionId || r.question || '');
    if (!qId || !mongoose.Types.ObjectId.isValid(qId) || !validQuestionMap.has(qId)) {
      throw new ServiceError(400, 'Response contains an invalid question ID for this exam');
    }
    if (seenQuestionIds.has(qId)) {
      throw new ServiceError(400, 'Responses must contain unique question IDs');
    }
    seenQuestionIds.add(qId);

    const selectedOption = r.selectedOption === null || r.selectedOption === undefined
      ? ''
      : String(r.selectedOption);

    sanitizedResponses.push({
      question: new mongoose.Types.ObjectId(qId),
      selectedOption
    });
  }

  // Atomic versioned write — only proceeds if clientSeq > autoSaveSeq stored in DB.
  const updateResult = await ExamSession.updateOne(
    { _id: session._id, status: 'in_progress', autoSaveSeq: { $lt: clientSeq } },
    { $set: { responses: sanitizedResponses }, $max: { autoSaveSeq: clientSeq } }
  );

  if (updateResult.matchedCount === 0) {
    throw new ServiceError(409, 'Stale autosave: a newer snapshot has already been saved. No answers were lost.');
  }

  return {
    success: true,
    message: 'Progress saved successfully',
    savedCount: sanitizedResponses.length,
    savedVersion: clientSeq,
    responses: sanitizedResponses.map((item) => ({
      question: item.question,
      selectedOption: item.selectedOption
    }))
  };
};
