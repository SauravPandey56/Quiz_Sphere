import { ServiceError } from '../../shared/errors/ServiceError.js';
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
    if (error instanceof ServiceError) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    console.error('Start attempt error:', error);
    res.status(500).json({ message: 'Unable to start exam' });
  }
};

export const submitAttempt = async (req, res) => {
  try {
    const session = await submitExamAttempt(req.params.attemptId, req.user, req.body.responses);
    res.json(session);
  } catch (error) {
    if (error instanceof ServiceError) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    console.error('Submit attempt error:', error);
    res.status(500).json({ message: 'Unable to evaluate exam submission' });
  }
};

export const getAttempts = async (req, res) => {
  try {
    const mappedSessions = await listAttemptsForUser(req.user);
    res.json(mappedSessions);
  } catch (error) {
    if (error instanceof ServiceError) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    console.error('Get attempts error:', error);
    res.status(500).json({ message: 'Unable to load attempts' });
  }
};

export const getLeaderboard = async (req, res) => {
  try {
    const mappedLeaderboard = await listLeaderboardEntries();
    res.json(mappedLeaderboard);
  } catch (error) {
    if (error instanceof ServiceError) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    console.error('Get leaderboard error:', error);
    res.status(500).json({ message: 'Unable to load leaderboard' });
  }
};

export const getAttemptById = async (req, res) => {
  try {
    const raw = await getAttemptDetailsById(req.params.attemptId, req.user);
    res.json(raw);
  } catch (error) {
    if (error instanceof ServiceError) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    console.error('Get attempt by ID error:', error);
    res.status(500).json({ message: 'Unable to load attempt' });
  }
};

export const saveAttemptProgress = async (req, res) => {
  try {
    const result = await saveAttemptProgressSnapshot(req.params.attemptId, req.user, req.body);
    res.json(result);
  } catch (error) {
    if (error instanceof ServiceError) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    console.error('Save attempt progress error:', error);
    res.status(500).json({ message: 'Unable to save attempt progress' });
  }
};
