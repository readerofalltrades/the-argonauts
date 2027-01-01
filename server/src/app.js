import path from 'node:path';
import express from 'express';
import { env } from './config/env.js';
import { pool } from './db/pool.js';
import { authRoutes } from './routes/authRoutes.js';
import { serveClientSite } from './middleware/clientSite.js';
import { sessionMiddleware } from './middleware/session.js';
import { profileRoutes } from './routes/profileRoutes.js';
import { calendarRoutes } from './routes/calendarRoutes.js';
import { sessionRoutes, timerRoutes } from './routes/sessionRoutes.js';
import { eventRoutes } from './routes/eventRoutes.js';
import { friendRoutes } from './routes/friendRoutes.js';
import { leaderboardRoutes } from './routes/leaderboardRoutes.js';

export const app = express();

const isProduction = env.nodeEnv === 'production';

// The tunnel handles HTTPS and passes requests on as plain HTTP. Trusting that one hop lets Express
// read the original protocol from X-Forwarded-Proto, which decides if the login cookie is secure.
if (isProduction) app.set('trust proxy', 1);

app.use(express.json());
app.use('/api', sessionMiddleware); // only the API needs the login; files skip the database lookup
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

// In development, Vite serves the site on its own port. Keep this after every API route.
if (isProduction) serveClientSite(app, path.resolve(import.meta.dirname, '../../client/dist'));
