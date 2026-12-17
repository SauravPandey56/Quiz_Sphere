import express from 'express';
import authRoutes from '../modules/auth/auth.routes.js';
import courseRoutes from '../modules/courses/course.routes.js';
import quizRoutes from '../modules/quizzes/quiz.routes.js';
import sessionRoutes from '../modules/exam-sessions/session.routes.js';
import userRoutes from '../modules/users/user.routes.js';
import settingRoutes from '../modules/settings/setting.routes.js';
import feedbackRoutes from '../modules/feedback/feedback.routes.js';
import adminAuthRoutes from '../modules/admin/adminAuth.routes.js';
import notificationRoutes from '../modules/notifications/notification.routes.js';

const router = express.Router();

router.use('/auth', authRoutes);
router.use('/admin/auth', adminAuthRoutes);
router.use('/courses', courseRoutes);
router.use('/quizzes', quizRoutes);
router.use('/attempts', sessionRoutes);
router.use('/users', userRoutes);
router.use('/settings', settingRoutes);
router.use('/', feedbackRoutes);
router.use('/notifications', notificationRoutes);

router.get('/health', (req, res) => {
  res.json({ message: 'API is running...' });
});

export default router;
