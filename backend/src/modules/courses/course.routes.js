import express from 'express';
import { getCourses, createCourse, deactivateCourse } from './course.controller.js';
import { protect, authorize } from '../../shared/middleware/auth.js';

const router = express.Router();

router.route('/')
  .get(getCourses)
  .post(protect, authorize('admin', 'examiner'), createCourse); // Examiner allowed to dynamically add courses

router.route('/:id')
  .delete(protect, authorize('admin'), deactivateCourse);

export default router;
