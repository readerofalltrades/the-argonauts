import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import * as friends from '../repositories/friendRepository.js';

export const friendRoutes = Router();

const requestBody = z.object({ email: z.string().trim().pipe(z.email()) });
const userIdParam = z.string().regex(/^[1-9]\d{0,17}$/);

friendRoutes.use(requireAuth);

friendRoutes.get('/', async (req, res) => {
  res.set('Cache-Control', 'no-store');

  const rows = await friends.findConnections(req.user.user_id);
  const pending = rows.filter((row) => row.status === 'pending');

  res.json({
    friends: rows.filter((row) => row.status === 'accepted'),
    incoming: pending.filter((row) => !row.sentByMe),
    outgoing: pending.filter((row) => row.sentByMe),
  });
});

friendRoutes.post('/', async (req, res) => {
  const body = requestBody.safeParse(req.body);
  if (!body.success) {
    return res.status(400).json({ error: 'invalid_email' });
  }

  const userId = req.user.user_id;
  const otherId = await friends.findUserIdByEmail(body.data.email);

  if (!otherId) {
    return res.status(404).json({ error: 'user_not_found' });
  }
  if (String(otherId) === String(userId)) {
    return res.status(400).json({ error: 'cannot_add_self' });
  }

  const existing = await friends.findBetween(userId, otherId);

  if (existing?.status === 'accepted') {
    return res.status(409).json({ error: 'already_friends' });
  }
  if (existing) {
    if (String(existing.requesterId) === String(userId)) {
      return res.status(409).json({ error: 'already_requested' });
    }
    // They already asked us, so sending a request back accepts theirs.
    await friends.acceptRequest(userId, otherId);
    return res.json({ result: 'accepted' });
  }

  try {
    await friends.createRequest(userId, otherId);
  } catch (err) {
    // Both people pressed "send" at the same moment.
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'already_requested' });
    }
    throw err;
  }

  res.status(201).json({ result: 'requested' });
});

friendRoutes.patch('/:userId/accept', async (req, res) => {
  const id = userIdParam.safeParse(req.params.userId);
  const accepted = id.success && (await friends.acceptRequest(req.user.user_id, id.data));

  if (!accepted) {
    return res.status(404).json({ error: 'request_not_found' });
  }
  res.status(204).end();
});

friendRoutes.delete('/:userId', async (req, res) => {
  const id = userIdParam.safeParse(req.params.userId);
  const removed = id.success && (await friends.deleteBetween(req.user.user_id, id.data));

  if (!removed) {
    return res.status(404).json({ error: 'not_found' });
  }
  res.status(204).end();
});
