import express from 'express';
import {
  addQuestion,
  getQuestionsForQuiz,
  updateQuestion,
  deleteQuestion
} from './question.controller.js';
import { protect, authorize } from '../../shared/middleware/auth.js';

const router = express.Router({ mergeParams: true }); // Important to access quizId from parent router

router.route('/')
  .post(protect, authorize('examiner', 'admin'), addQuestion)
  .get(protect, getQuestionsForQuiz);

router.route('/:questionId')
  .put(protect, authorize('examiner', 'admin'), updateQuestion)
  .delete(protect, authorize('examiner', 'admin'), deleteQuestion);

export default router;
