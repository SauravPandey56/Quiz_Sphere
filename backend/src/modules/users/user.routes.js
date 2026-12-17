import express from 'express';
import {
  getUsers,
  deleteUser,
  toggleBlockUser,
  getGlobalPerformance,
  updateProfile,
  createUserByAdmin,
  correctAcademicDetails,
  getAcademicDetailHistory
} from './user.controller.js';
import { protect, authorize } from '../../shared/middleware/auth.js';

const router = express.Router();

router.use(protect);

// Allowed for all properly authenticated users
router.route('/profile')
  .put(updateProfile);

// STRICTLY Admins only beyond this point
router.use(authorize('admin'));

router.route('/')
  .get(getUsers);

router.route('/performance')
  .get(getGlobalPerformance);

router.route('/:id')
  .delete(deleteUser);

// E-07: admin-only correction of a candidate's campus/branch/semester/section,
// with an audit trail.
router.route('/:id/academic-details')
  .put(correctAcademicDetails);
router.get('/:id/academic-details/history', getAcademicDetailHistory);

router.route('/:id/toggle-block')
  .put(toggleBlockUser);

router.post('/create', authorize('admin'), createUserByAdmin);

export default router;
