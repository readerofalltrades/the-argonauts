import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import * as leaderboard from '../repositories/leaderboardRepository.js';

export const leaderboardRoutes = Router();

const closeBody = z.object({ nextName: z.string().trim().min(1).max(100) });

leaderboardRoutes.use(requireAuth);

leaderboardRoutes.get('/', async (req, res) => {
  res.set('Cache-Control', 'no-store');

  const seasons = await leaderboard.findSeasons();
  const active = seasons.find((season) => season.status === 'active');
  const selected = req.query.season ?? active?.seasonId ?? 'all';
  const friendsOnly = req.query.friends === '1';
  const userId = req.user.user_id;

  let standings;

  if (selected === 'all') {
    standings = await leaderboard.findAllTimeStandings(userId, friendsOnly);
  } else {
    const season = seasons.find((item) => item.seasonId === selected);
    if (!season) {
      return res.status(404).json({ error: 'season_not_found' });
    }
    const find =
      season.status === 'active'
        ? leaderboard.findSeasonStandings
        : leaderboard.findArchivedStandings;
    standings = await find(season.seasonId, userId, friendsOnly);
  }

  res.json({ seasons, selected, standings });
});

leaderboardRoutes.post('/close-season', requireRole('admin'), async (req, res) => {
  const body = closeBody.safeParse(req.body);
  if (!body.success) {
    return res.status(400).json({ error: 'invalid_name' });
  }

  const closed = await leaderboard.closeActiveSeason(body.data.nextName);
  if (!closed) {
    return res.status(409).json({ error: 'no_active_season' });
  }
  res.status(204).end();
});
