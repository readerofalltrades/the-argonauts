import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  findDailyActivity,
  findRecentSessions,
  findStreak,
  findStatisticsSummary,
  findStatisticsHistory,
  findStatisticsBreakdowns,
} from '../repositories/profileRepository.js';
import { findTotalScore } from '../repositories/scoreRepository.js';

export const profileRoutes = Router();

profileRoutes.get('/journal', requireAuth, async (req, res) => {
  res.set('Cache-Control', 'no-store');

  const status = req.query.status ?? 'all';
  const limit = Number(req.query.limit ?? 10);

  if (!['all', 'completed', 'ended_early'].includes(status)) {
    return res.status(400).json({ error: 'invalid_status' });
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 200) {
    return res.status(400).json({ error: 'invalid_limit' });
  }

  res.json(await findRecentSessions(req.user.user_id, { status, limit }));
});

profileRoutes.get('/heatmap', requireAuth, async (req, res) => {
  res.set('Cache-Control', 'no-store');

  const days = await findDailyActivity(req.user.user_id);
  res.json({ days });
});

// The only score a member sees: their total. Scores per session are never sent to the browser.
profileRoutes.get('/score', requireAuth, async (req, res) => {
  res.set('Cache-Control', 'no-store');

  res.json({ score: await findTotalScore(req.user.user_id) });
});

profileRoutes.get('/streak', requireAuth, async (req, res) => {
  res.set('Cache-Control', 'no-store');

  const streak = await findStreak(req.user.user_id);
  res.json({ streak });
});

profileRoutes.get('/statistics', requireAuth, async (req, res) => {
  res.set('Cache-Control', 'no-store');

  const range = req.query.days ?? '30';

  if (range !== '30' && range !== '90') {
    return res.status(400).json({ error: 'invalid_range' });
  }

  const days = Number(range);
  const userId = req.user.user_id;

  const [summary, history, { byEventType, byWeekdayHour }] = await Promise.all([
    findStatisticsSummary(userId, days),
    findStatisticsHistory(userId, days),
    findStatisticsBreakdowns(userId, days),
  ]);

  res.json({
    days,
    summary,
    history,
    byEventType,
    byWeekdayHour,
  });
});
