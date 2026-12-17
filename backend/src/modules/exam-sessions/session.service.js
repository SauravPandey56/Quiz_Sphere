import mongoose from 'mongoose';
import ExamDeployment from '../quizzes/examDeployment.model.js';
import Quiz from '../quizzes/quiz.model.js';
import ExamSession from './examSession.model.js';
import Question from '../questions/question.model.js';
import { ServiceError } from '../../shared/errors/ServiceError.js';
import { evaluateAttemptResponses } from './scoring.service.js';
import { getDeploymentWindowState, isCandidateEligible } from '../../shared/utils/examEligibility.js';
import { getSessionDeadline, isPastDeadline, isPastSubmissionWindow } from './examDeadline.js';
import { findApprovedDeploymentIds } from './approvedScope.js';
import { getQuestionIdSet } from './questionIdCache.js';

const getDeploymentWithQuiz = (deploymentId) => ExamDeployment.findById(deploymentId).populate({
  path: 'quiz',
  populate: { path: 'course', select: 'name' }
});

// Autosave only needs the deadline fields and the quiz's approval status, so
// it reads them as plain objects without the course populate (Phase F §19).
// Not cached: a stopped, extended or un-approved exam is seen immediately.
const getDeploymentForAutosave = (deploymentId) => ExamDeployment.findById(deploymentId)
  .select('quiz duration endTime status')
  .populate({ path: 'quiz', select: 'status' })
  .lean();

const ALREADY_COMPLETED_MESSAGE = 'Attempt not found or already completed';

// E-02 follow-up: a session that was started on a quiz that is not approved
// (possible only before the E-02 fix) can no longer save or submit answers.
// The cleanup job finalizes such sessions from their saved answers, and they
// are excluded from leaderboard and analytics.
const assertQuizApprovedForCandidate = (deployment) => {
  if (deployment.quiz?.status !== 'APPROVED') {
    throw new ServiceError(403, 'This exam has not been approved; answers can no longer be saved or submitted');
  }
};

// Atomically finalizes an in-progress session using the existing scoring
// service. The status filter guarantees that at most one finalization ever
// succeeds, so repeated or simultaneous submits cannot re-score an attempt.
// When `expectedAutoSaveSeq` is given, the write also requires that no newer
// autosave landed after the snapshot was read (used for late finalization).
const finalizeSession = async ({ sessionId, deployment, responses, status, endTime, expectedAutoSaveSeq }) => {
  const questions = await Question.find({ quiz: deployment.quiz._id });
  const evaluation = evaluateAttemptResponses({ responses, questions, quiz: deployment.quiz });

  const filter = { _id: sessionId, status: 'in_progress' };
  if (expectedAutoSaveSeq !== undefined) filter.autoSaveSeq = expectedAutoSaveSeq;

  return ExamSession.findOneAndUpdate(filter, {
    $set: {
      responses: evaluation.processedResponses,
      score: evaluation.score,
      totalCorrect: evaluation.totalCorrect,
      totalIncorrect: evaluation.totalIncorrect,
      totalNegativeMarks: evaluation.totalNegativeMarks,
      status,
      endTime
    }
  }, { new: true });
};

// Converts the stored autosave snapshot into scoring input, keeping only
// answers to questions that still belong to the exam.
const snapshotResponses = (session, questionIds) => (session.responses || [])
  .map((r) => ({ questionId: String(r.question?._id || r.question), selectedOption: r.selectedOption }))
  .filter((r) => questionIds.has(r.questionId));

// Finalizes a session whose submission window has closed, scoring only the
// last snapshot saved in time. Retries if an autosave raced the read; returns
// null if another request finalized the session first.
const finalizeExpiredSession = async (sessionId, deployment) => {
  const questionIds = new Set((await Question.find({ quiz: deployment.quiz._id }).select('_id'))
    .map((q) => q._id.toString()));

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const current = await ExamSession.findById(sessionId);
    if (!current || current.status !== 'in_progress') return null;

    const deadline = getSessionDeadline(current, deployment);
    const finalized = await finalizeSession({
      sessionId,
      deployment,
      responses: snapshotResponses(current, questionIds),
      status: 'auto_submitted',
      endTime: deadline !== null ? new Date(Math.min(deadline, Date.now())) : new Date(),
      expectedAutoSaveSeq: current.autoSaveSeq
    });
    if (finalized) return finalized;
  }
  return null;
};

export const startExamAttempt = async (deploymentId, user) => {
  if (!deploymentId) {
    throw new ServiceError(400, 'deploymentId is required');
  }

  const deployment = await getDeploymentWithQuiz(deploymentId);
  if (!deployment || !deployment.quiz?.isActive) {
    throw new ServiceError(404, 'Exam not found or inactive');
  }

  // E-02: only quizzes that completed the review/approval workflow can be taken.
  if (deployment.quiz.status !== 'APPROVED') {
    throw new ServiceError(403, 'This exam has not been approved yet');
  }

  if (!isCandidateEligible(deployment, user)) {
    throw new ServiceError(403, 'You are not eligible for this exam');
  }

  const windowState = getDeploymentWindowState(deployment);
  if (windowState !== 'LIVE') {
    throw new ServiceError(400, `Exam is currently ${windowState.toLowerCase()}`);
  }

  // E-09: an abandoned attempt whose time ran out is finalized (from its saved
  // answers) instead of being resumed with a fresh-looking session.
  const staleSession = await ExamSession.findOne({
    candidate: user._id,
    examDeployment: deployment._id,
    status: 'in_progress'
  });
  if (staleSession && isPastSubmissionWindow(staleSession, deployment)) {
    await finalizeExpiredSession(staleSession._id, deployment);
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

  if (!mongoose.Types.ObjectId.isValid(attemptId)) {
    throw new ServiceError(400, ALREADY_COMPLETED_MESSAGE);
  }
  const session = await ExamSession.findById(attemptId);
  if (!session || ['submitted', 'auto_submitted'].includes(session.status)) {
    throw new ServiceError(400, ALREADY_COMPLETED_MESSAGE);
  }
  if (session.candidate.toString() !== user._id.toString()) {
    throw new ServiceError(403, 'Not authorized');
  }

  const deployment = await getDeploymentWithQuiz(session.examDeployment);
  if (!deployment?.quiz) {
    throw new ServiceError(404, 'Exam not found');
  }
  assertQuizApprovedForCandidate(deployment);

  // E-03: past the deadline plus latency grace, the request body is ignored and
  // only the answers saved in time are scored (see examDeadline.js).
  if (isPastSubmissionWindow(session, deployment)) {
    const finalized = await finalizeExpiredSession(session._id, deployment);
    if (!finalized) throw new ServiceError(400, ALREADY_COMPLETED_MESSAGE);
    return {
      ...finalized.toObject(),
      lateSubmission: true,
      message: 'Time limit had passed: only answers saved before the deadline were scored.'
    };
  }

  const finalized = await finalizeSession({
    sessionId: session._id,
    deployment,
    responses,
    status: isPastDeadline(session, deployment) ? 'auto_submitted' : 'submitted',
    endTime: new Date()
  });
  if (!finalized) {
    // A concurrent submit (or an expiry finalization) won the race.
    throw new ServiceError(400, ALREADY_COMPLETED_MESSAGE);
  }
  return finalized;
};

// Candidates see their own attempts, examiners only attempts on exams they
// own, admins everything.
const buildAttemptListQuery = async (user) => {
  if (user.role === 'candidate') return { candidate: user._id };
  if (user.role === 'admin') return {};
  if (user.role === 'examiner') {
    const quizIds = await Quiz.find({ examiner: user._id }).distinct('_id');
    const deploymentIds = await ExamDeployment.find({ quiz: { $in: quizIds } }).distinct('_id');
    return { examDeployment: { $in: deploymentIds } };
  }
  throw new ServiceError(403, 'Not authorized');
};

export const listAttemptsForUser = async (user) => {
  const query = await buildAttemptListQuery(user);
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
  const approvedDeploymentIds = await findApprovedDeploymentIds();
  const sessions = await ExamSession.find({
    status: { $in: ['submitted', 'auto_submitted'] },
    examDeployment: { $in: approvedDeploymentIds }
  })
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

export const getAttemptDetailsById = async (attemptId, user, { skipExpiryCheck = false } = {}) => {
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

  // E-09: opening an attempt whose time has run out finalizes it on the server
  // (scoring the answers saved in time) instead of showing a frozen 00:00.
  if (!skipExpiryCheck && session.status === 'in_progress' && isPastSubmissionWindow(session, session.examDeployment)) {
    await finalizeExpiredSession(session._id, session.examDeployment);
    const refreshed = await getAttemptDetailsById(attemptId, user, { skipExpiryCheck: true });
    return { ...refreshed, autoFinalized: true };
  }

  const raw = session.toObject();
  const deadline = raw.status === 'in_progress' ? getSessionDeadline(session, session.examDeployment) : null;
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
  if (deadline !== null) {
    // Lets the client run its countdown from server time (no clock-skew drift).
    raw.deadline = new Date(deadline).toISOString();
    raw.serverNow = new Date().toISOString();
  }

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

  // Plain object, without the stored responses: autosave only checks owner,
  // status and start time here; the versioned update below does the write.
  const session = await ExamSession.findById(attemptId)
    .select('candidate status startTime examDeployment')
    .lean();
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

  const deployment = await getDeploymentForAutosave(session.examDeployment);
  if (!deployment?.quiz) {
    throw new ServiceError(404, 'Exam deployment not found');
  }
  assertQuizApprovedForCandidate(deployment);

  // Same server-side window as final submission (deadline + latency grace).
  if (isPastSubmissionWindow(session, deployment)) {
    throw new ServiceError(400, 'Exam time has expired');
  }

  if (typeof clientSeq !== 'number' || !Number.isInteger(clientSeq) || clientSeq < 1) {
    throw new ServiceError(400, 'clientSeq must be a positive integer');
  }

  if (!Array.isArray(responses)) {
    throw new ServiceError(400, 'responses must be an array');
  }

  const requestedIds = responses.map((r) => String(r?.questionId || r?.question || ''));
  const validQuestionMap = await getQuestionIdSet(deployment.quiz._id, requestedIds);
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

// ---------------------------------------------------------------------------
// Scheduled cleanup (run by scripts/sweepExpiredSessions.js every 60 s).
//
// Finalizes in-progress sessions that can never legitimately continue:
//   - expired: past the deadline + grace (same rule as autosave/submit/open);
//   - on an unapproved quiz: started before the E-02 fix; candidates can no
//     longer save, submit or load questions for them.
// Both are finalized with finalizeExpiredSession: the same atomic, snapshot-
// scored path used everywhere else. The status guard in that update makes the
// sweep idempotent and safe when several app instances run it at once.
// Sessions on PAUSED deployments are skipped until a pause-time policy exists.
// ---------------------------------------------------------------------------
export const SWEEP_MIN_AGE_MS = 60 * 1000;

export const sweepStaleSessions = async ({ now = Date.now(), batchSize = 200, maxScan = 5000 } = {}) => {
  const summary = {
    scanned: 0,
    finalizedExpired: 0,
    finalizedUnapproved: 0,
    skippedPaused: 0,
    notExpired: 0,
    orphaned: 0,
    alreadyFinalized: 0
  };
  const cutoff = new Date(now - SWEEP_MIN_AGE_MS);
  let cursor = null;

  while (summary.scanned < maxScan) {
    const filter = { status: 'in_progress', startTime: { $lt: cutoff } };
    if (cursor) {
      filter.$or = [
        { startTime: { $gt: cursor.startTime } },
        { startTime: cursor.startTime, _id: { $gt: cursor._id } }
      ];
    }
    const page = await ExamSession.find(filter)
      .sort({ startTime: 1, _id: 1 })
      .limit(Math.min(batchSize, maxScan - summary.scanned))
      .select('_id examDeployment startTime')
      .lean();
    if (page.length === 0) break;
    summary.scanned += page.length;
    cursor = page[page.length - 1];

    const deploymentIds = [...new Set(page.map((s) => String(s.examDeployment)))];
    const deployments = await ExamDeployment.find({ _id: { $in: deploymentIds } }).populate('quiz');
    const byId = new Map(deployments.map((d) => [String(d._id), d]));

    for (const session of page) {
      const deployment = byId.get(String(session.examDeployment));
      if (!deployment?.quiz) {
        summary.orphaned += 1;
        continue;
      }
      if (deployment.isPaused) {
        summary.skippedPaused += 1;
        continue;
      }
      const unapproved = deployment.quiz.status !== 'APPROVED';
      if (!unapproved && !isPastSubmissionWindow(session, deployment, now)) {
        summary.notExpired += 1;
        continue;
      }
      const finalized = await finalizeExpiredSession(session._id, deployment);
      if (!finalized) summary.alreadyFinalized += 1;
      else if (unapproved) summary.finalizedUnapproved += 1;
      else summary.finalizedExpired += 1;
    }

    if (page.length < batchSize) break;
  }

  return summary;
};
