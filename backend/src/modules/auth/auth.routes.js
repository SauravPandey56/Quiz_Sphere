import express from 'express';
import { registerUser, loginUser, getMe } from './auth.controller.js';
import { protect } from '../../shared/middleware/auth.js';
import { authLimiter, loginFloodLimiter } from '../../shared/middleware/rateLimiter.js';

const router = express.Router();

router.post('/register', authLimiter, registerUser);
router.post('/login', loginFloodLimiter, loginUser);
router.get('/me', protect, getMe);

export default router;
