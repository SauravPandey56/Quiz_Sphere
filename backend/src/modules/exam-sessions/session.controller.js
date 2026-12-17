import { sendErrorResponse } from '../../shared/errors/sendErrorResponse.js';
import {
  startExamAttempt,
  submitExamAttempt,
  listAttemptsForUser,
  listLeaderboardEntries,
  getAttemptDetailsById,
  saveAttemptProgressSnapshot
} from './session.service.js';

export const startAttempt = async (req, res) => {
  try {
    const deploymentId = req.body.deploymentId || req.body.quizId;
    const { statusCode, data } = await startExamAttempt(deploymentId, req.user);
    res.status(statusCode).json(data);
  } catch (error) {
    sendErrorResponse(res, error, 'Unable to start exam');
  }
};

export const submitAttempt = async (req, res) => {
  try {
    const session = await submitExamAttempt(req.params.attemptId, req.user, req.body.responses);
    res.json(session);
  } catch (error) {
    sendErrorResponse(res, error, 'Unable to evaluate exam submission');
  }
};

export const getAttempts = async (req, res) => {
  try {
    const mappedSessions = await listAttemptsForUser(req.user);
    res.json(mappedSessions);
  } catch (error) {
    sendErrorResponse(res, error, 'Unable to load attempts');
  }
};

export const getLeaderboard = async (req, res) => {
  try {
    const mappedLeaderboard = await listLeaderboardEntries();
    res.json(mappedLeaderboard);
  } catch (error) {
    sendErrorResponse(res, error, 'Unable to load leaderboard');
  }
};

export const getAttemptById = async (req, res) => {
  try {
    const raw = await getAttemptDetailsById(req.params.attemptId, req.user);
    res.json(raw);
  } catch (error) {
    sendErrorResponse(res, error, 'Unable to load attempt');
  }
};

export const saveAttemptProgress = async (req, res) => {
  try {
    const result = await saveAttemptProgressSnapshot(req.params.attemptId, req.user, req.body);
    res.json(result);
  } catch (error) {
    sendErrorResponse(res, error, 'Unable to save attempt progress');
  }
};
