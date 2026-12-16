import { z } from 'zod';
import * as authService from '../services/authService.js';

const loginBody = z.object({ credential: z.string().min(1) });

const regenerate = (req) =>
  new Promise((resolve, reject) => req.session.regenerate((e) => (e ? reject(e) : resolve())));
const save = (req) =>
  new Promise((resolve, reject) => req.session.save((e) => (e ? reject(e) : resolve())));
const destroy = (req) =>
  new Promise((resolve, reject) => req.session.destroy((e) => (e ? reject(e) : resolve())));

function toPublicUser(u) {
  return {
    id: u.user_id,
    email: u.email,
    displayName: u.display_name,
    avatarUrl: u.avatar_url,
    role: u.role,
    exp: u.exp,
    timeZone: u.time_zone,
  };
}

export async function googleLogin(req, res) {
  const parsed = loginBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'invalid_request' });
  }

  let user;
  try {
    user = await authService.loginWithGoogle(parsed.data.credential);
  } catch (err) {
    if (err instanceof authService.InvalidTokenError) {
      return res.status(401).json({ error: 'invalid_token' });
    }
    throw err; // Express 5 forwards rejected promises to the error handler
  }

  await regenerate(req); // fresh session id on login, which prevents session fixation
  req.session.userId = user.user_id;
  await save(req);

  res.json({ user: toPublicUser(user) });
}

export function me(req, res) {
  res.set('Cache-Control', 'no-store');
  res.json({ user: toPublicUser(req.user) });
}

export async function logout(req, res) {
  await destroy(req);
  res.clearCookie('argo.sid');
  res.status(204).end();
}
