import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import {
  countAcceptedFriends,
  findDailyActivity,
  findRecentSessions,
  findStatisticsSummary,
  findStatisticsBreakdowns,
} from '../repositories/profileRepository.js';
import { findCurrentRank } from '../repositories/leaderboardRepository.js';
import { findTotalScore } from '../repositories/scoreRepository.js';
import { updateTimeZone } from '../repositories/userRepository.js';
import { closeExpiredSession } from '../services/sessionService.js';
import { isValidTimeZone, localDateOf } from '../services/streakRules.js';
import { getStreak } from '../services/streakService.js';

export const profileRoutes = Router();

const todayFor = (user) => localDateOf(new Date(), user.time_zone);

const timeZoneBody = z.object({ timeZone: z.string().min(1).max(64).refine(isValidTimeZone) });

// The browser sends its time zone when it differs from the saved one.
profileRoutes.put('/time-zone', requireAuth, async (req, res) => {
  const parsed = timeZoneBody.safeParse(req.body);
  if (!parsed.success || !(await updateTimeZone(req.user.user_id, parsed.data.timeZone))) {
    return res.status(400).json({ error: 'invalid_time_zone' });
  }
  res.status(204).end();
});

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

  const today = todayFor(req.user);
  const days = await findDailyActivity(req.user.user_id, today);
  res.json({ today, days });
});

// Private header aggregates. No per-session scores or other members’ details.
profileRoutes.get('/score', requireAuth, async (req, res) => {
  res.set('Cache-Control', 'no-store');

  const { user_id: userId, created_at: memberSince } = req.user;
  await closeExpiredSession(userId);
  const [score, seasonRank, friendCount] = await Promise.all([
    findTotalScore(userId), findCurrentRank(userId), countAcceptedFriends(userId),
  ]);
  res.json({ score, seasonRank, friendCount, memberSince });
});

profileRoutes.get('/streak', requireAuth, async (req, res) => {
  res.set('Cache-Control', 'no-store');

  await closeExpiredSession(req.user.user_id);
  res.json({ streak: await getStreak(req.user) });
});

profileRoutes.get('/statistics', requireAuth, async (req, res) => {
  res.set('Cache-Control', 'no-store');

  const range = req.query.days ?? '30';

  if (!['7', '30', '90', 'all'].includes(range)) {
    return res.status(400).json({ error: 'invalid_range' });
  }

  const days = range === 'all' ? range : Number(range);
  const userId = req.user.user_id;
  const today = todayFor(req.user);

  const [summary, { byEventType, byWeekdayHour }] = await Promise.all([
    findStatisticsSummary(userId, days, today),
    findStatisticsBreakdowns(userId, days, today),
  ]);

  res.json({
    days,
    summary,
    byEventType,
    byWeekdayHour,
  });
});
