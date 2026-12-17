import { sendErrorResponse } from '../../shared/errors/sendErrorResponse.js';
import {
  createQuestionForQuiz,
  listQuestionsForQuiz,
  updateQuestionForQuiz,
  deleteQuestionForQuiz,
  duplicateQuestionForQuiz,
  reorderQuestionsForQuiz,
  bulkCreateQuestionsForQuiz
} from './question.service.js';

export const addQuestion = async (req, res) => {
  try {
    const question = await createQuestionForQuiz(req.params.quizId, req.user, req.body);
    res.status(201).json(question);
  } catch (error) {
    sendErrorResponse(res, error);
  }
};

export const getQuestionsForQuiz = async (req, res) => {
  try {
    const questions = await listQuestionsForQuiz(req.params.quizId, req.user);
    res.json(questions);
  } catch (error) {
    sendErrorResponse(res, error);
  }
};

export const updateQuestion = async (req, res) => {
  try {
    const question = await updateQuestionForQuiz(
      req.params.quizId,
      req.params.questionId,
      req.user,
      req.body
    );
    res.json(question);
  } catch (error) {
    sendErrorResponse(res, error);
  }
};

export const deleteQuestion = async (req, res) => {
  try {
    const result = await deleteQuestionForQuiz(req.params.quizId, req.params.questionId, req.user);
    res.json(result);
  } catch (error) {
    sendErrorResponse(res, error);
  }
};

export const duplicateQuestion = async (req, res) => {
  try {
    const question = await duplicateQuestionForQuiz(req.params.quizId, req.params.questionId, req.user);
    res.status(201).json(question);
  } catch (error) {
    sendErrorResponse(res, error);
  }
};

export const reorderQuestions = async (req, res) => {
  try {
    const result = await reorderQuestionsForQuiz(req.params.quizId, req.user, req.body);
    res.json(result);
  } catch (error) {
    sendErrorResponse(res, error);
  }
};

export const bulkCreateQuestions = async (req, res) => {
  try {
    const result = await bulkCreateQuestionsForQuiz(req.params.quizId, req.user, req.body);
    res.status(201).json(result);
  } catch (error) {
    sendErrorResponse(res, error, undefined, Array.isArray(error.details) ? { errors: error.details } : {});
  }
};
