import { Router } from 'express';
import { googleLogin, logout, me } from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';

export const authRoutes = Router();

authRoutes.post('/google', googleLogin);
authRoutes.get('/me', requireAuth, me);
authRoutes.post('/logout', logout);
