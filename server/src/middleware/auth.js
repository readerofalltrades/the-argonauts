import * as userRepository from '../repositories/userRepository.js';

const destroySession = (req) => new Promise((resolve) => req.session.destroy(() => resolve()));

export async function requireAuth(req, res, next) {
  const userId = req.session?.userId;
  if (!userId) {
    return res.status(401).json({ error: 'unauthenticated' });
  }

  const user = await userRepository.findById(userId);
  if (!user) {
    // Session points at a user that no longer exists.
    await destroySession(req);
    return res.status(401).json({ error: 'unauthenticated' });
  }

  req.user = user;
  next();
}

// Use after requireAuth: router.post('/seasons/close', requireAuth, requireRole('admin'), ...)
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user?.role)) {
      return res.status(403).json({ error: 'forbidden' });
    }
    next();
  };
}
