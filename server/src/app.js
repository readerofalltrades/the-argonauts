import express from 'express';
import { pool } from './db/pool.js';
import { authRoutes } from './routes/authRoutes.js';
import { sessionMiddleware } from './middleware/session.js';
import { profileRoutes } from './routes/profileRoutes.js';
import { calendarRoutes } from './routes/calendarRoutes.js';
import { sessionRoutes, timerRoutes } from './routes/sessionRoutes.js';
import { eventRoutes } from './routes/eventRoutes.js';
import { friendRoutes } from './routes/friendRoutes.js';
import { leaderboardRoutes } from './routes/leaderboardRoutes.js';

export const app = express();

app.use(express.json());
app.use(sessionMiddleware);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/profile', profileRoutes);
app.use('/api/v1/calendar', calendarRoutes);
app.use('/api/v1/timer', timerRoutes);
app.use('/api/v1/sessions', sessionRoutes);
app.use('/api/v1/events', eventRoutes);
app.use('/api/v1/friends', friendRoutes);
app.use('/api/v1/leaderboard', leaderboardRoutes);

app.get('/api/v1/health', async (_req, res) => {
  const [rows] = await pool.query('SELECT 1 AS ok');
  res.json({ status: 'ok', db: rows[0].ok === 1 });
});
