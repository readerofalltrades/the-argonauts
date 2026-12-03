import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  findDailyActivity,
  findRecentSessions,
  findStreak,
} from '../repositories/profileRepository.js';

export const profileRoutes = Router();

profileRoutes.get('/journal', requireAuth, async (req, res) => {
  res.set('Cache-Control', 'no-store');

  const sessions = await findRecentSessions(req.user.user_id);
  res.json({ sessions });
});

profileRoutes.get('/heatmap', requireAuth, async (req, res) => {
  res.set('Cache-Control', 'no-store');

  const days = await findDailyActivity(req.user.user_id);
  res.json({ days });
});

profileRoutes.get('/streak', requireAuth, async (req, res) => {
  res.set('Cache-Control', 'no-store');

  const streak = await findStreak(req.user.user_id);
  res.json({ streak });
});
