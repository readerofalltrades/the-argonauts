import { pool } from '../db/pool.js';

const SELECT_USER =
  'SELECT user_id, google_sub, email, display_name, avatar_url, role, exp, created_at FROM `User`';

export async function findByGoogleSub(googleSub, conn = pool) {
  const [rows] = await conn.query(`${SELECT_USER} WHERE google_sub = ?`, [googleSub]);
  return rows[0] ?? null;
}

export async function findById(userId, conn = pool) {
  const [rows] = await conn.query(`${SELECT_USER} WHERE user_id = ?`, [userId]);
  return rows[0] ?? null;
}

// One atomic statement, so two simultaneous first logins can't both insert.
// `role` and `exp` are deliberately not updated, so an admin promotion survives re-login.
export async function upsertFromGoogle({ googleSub, email, displayName, avatarUrl }, conn = pool) {
  await conn.query(
    'INSERT INTO `User` (google_sub, email, display_name, avatar_url) VALUES (?, ?, ?, ?) AS incoming ' +
      'ON DUPLICATE KEY UPDATE email = incoming.email, display_name = incoming.display_name, ' +
      'avatar_url = incoming.avatar_url',
    [googleSub, email, displayName, avatarUrl],
  );
}
