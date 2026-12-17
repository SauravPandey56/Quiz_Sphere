import express from 'express';
import { adminLogin, adminLogout, adminMe, adminPortalCheck } from './adminAuth.controller.js';
import { requireAdminSession } from '../../shared/middleware/auth.js';

const router = express.Router();

// Rate limiting for login is MongoDB-backed inside the service (shared by
// every instance, per IP and per email).
router.post('/login', adminLogin);
router.post('/portal-check', adminPortalCheck);
router.get('/me', requireAdminSession, adminMe);
router.post('/logout', requireAdminSession, adminLogout);

export default router;
