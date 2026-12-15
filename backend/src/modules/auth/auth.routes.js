import express from 'express';
import { registerUser, loginUser, getMe } from './auth.controller.js';
import { protect } from '../../shared/middleware/auth.js';
import { authLimiter } from '../../shared/middleware/rateLimiter.js';

const router = express.Router();

router.post('/register', authLimiter, registerUser);
router.post('/login', authLimiter, loginUser);
router.get('/me', protect, getMe);

export default router;
