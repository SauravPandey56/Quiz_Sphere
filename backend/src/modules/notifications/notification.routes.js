import express from 'express';
import { protect } from '../../shared/middleware/auth.js';
import { getNotifications, markAllAsRead } from './notification.controller.js';

const router = express.Router();

router.route('/')
  .get(protect, getNotifications);

router.route('/read-all')
  .put(protect, markAllAsRead);

export default router;
