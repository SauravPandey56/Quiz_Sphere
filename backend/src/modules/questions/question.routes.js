import express from 'express';
import {
  addQuestion,
  getQuestionsForQuiz,
  updateQuestion,
  deleteQuestion,
  duplicateQuestion,
  reorderQuestions,
  bulkCreateQuestions
} from './question.controller.js';
import { protect, authorize } from '../../shared/middleware/auth.js';

const router = express.Router({ mergeParams: true }); // Important to access quizId from parent router

router.route('/')
  .post(protect, authorize('examiner', 'admin'), addQuestion)
  .get(protect, getQuestionsForQuiz);

// Static paths must be registered before '/:questionId' so they are not
// captured as a question id.
router.put('/reorder', protect, authorize('examiner', 'admin'), reorderQuestions);
router.post('/bulk', protect, authorize('examiner', 'admin'), bulkCreateQuestions);

router.route('/:questionId')
  .put(protect, authorize('examiner', 'admin'), updateQuestion)
  .delete(protect, authorize('examiner', 'admin'), deleteQuestion);

router.post('/:questionId/duplicate', protect, authorize('examiner', 'admin'), duplicateQuestion);

export default router;
