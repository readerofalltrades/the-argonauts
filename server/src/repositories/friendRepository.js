import { pool } from '../db/pool.js';

// All accepted friends and pending requests that involve this member.
export async function findConnections(userId) {
  const [rows] = await pool.execute(
    `SELECT
       CAST(u.user_id AS CHAR) AS userId,
       u.display_name AS displayName,
       u.avatar_url AS avatarUrl,
       f.status,
       f.requester_id = ? AS sentByMe
     FROM \`Friendship\` AS f
     JOIN \`User\` AS u
       ON u.user_id = IF(f.requester_id = ?, f.receiver_id, f.requester_id)
     WHERE f.requester_id = ? OR f.receiver_id = ?
     ORDER BY u.display_name, u.user_id`,
    [userId, userId, userId, userId],
  );

  return rows;
}

export async function findUserIdByEmail(email) {
  const [rows] = await pool.execute(
    'SELECT user_id FROM `User` WHERE email = ? LIMIT 1',
    [email],
  );

  return rows[0]?.user_id ?? null;
}

// The table allows only one row per pair, whichever side sent it.
export async function findBetween(userId, otherId) {
  const [rows] = await pool.execute(
    `SELECT requester_id AS requesterId, status
     FROM \`Friendship\`
     WHERE (requester_id = ? AND receiver_id = ?)
        OR (requester_id = ? AND receiver_id = ?)`,
    [userId, otherId, otherId, userId],
  );

  return rows[0] ?? null;
}

export async function createRequest(requesterId, receiverId) {
  await pool.execute(
    'INSERT INTO `Friendship` (requester_id, receiver_id) VALUES (?, ?)',
    [requesterId, receiverId],
  );
}

// Only the receiver of a pending request can accept it.
export async function acceptRequest(receiverId, requesterId) {
  const [result] = await pool.execute(
    `UPDATE \`Friendship\`
     SET status = 'accepted', responded_at = UTC_TIMESTAMP()
     WHERE requester_id = ? AND receiver_id = ? AND status = 'pending'`,
    [requesterId, receiverId],
  );

  return result.affectedRows === 1;
}

// Used to decline, cancel and remove a friend.
export async function deleteBetween(userId, otherId) {
  const [result] = await pool.execute(
    `DELETE FROM \`Friendship\`
     WHERE (requester_id = ? AND receiver_id = ?)
        OR (requester_id = ? AND receiver_id = ?)`,
    [userId, otherId, otherId, userId],
  );

  return result.affectedRows > 0;
}
