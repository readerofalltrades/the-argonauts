import { pool } from '../db/pool.js';

export async function findStreak(userId, conn = pool) {
  const [rows] = await conn.query(
    `SELECT
       current_count AS currentDays,
       longest_count AS longestDays,
       DATE_FORMAT(last_qualifying_date, '%Y-%m-%d') AS lastDate,
       DATE_FORMAT(overtime_save_date, '%Y-%m-%d')   AS saveDate
     FROM \`Streak\`
     WHERE user_id = ?`,
    [userId],
  );
  return rows[0] ?? null;
}

export async function saveStreak(conn, userId, { currentDays, longestDays, lastDate, saveDate }) {
  await conn.query(
    `INSERT INTO \`Streak\` (user_id, current_count, longest_count, last_qualifying_date, overtime_save_date)
     VALUES (?, ?, ?, ?, ?) AS incoming
     ON DUPLICATE KEY UPDATE
       current_count = incoming.current_count,
       longest_count = incoming.longest_count,
       last_qualifying_date = incoming.last_qualifying_date,
       overtime_save_date = incoming.overtime_save_date`,
    [userId, currentDays, longestDays, lastDate, saveDate],
  );
}

// Ended reps that may have started on `date`. A local day can begin up to 14 hours before or
// 12 hours after the same UTC day, so this reads one day extra on both sides.
export async function findWorkAround(userId, date, conn = pool) {
  const [rows] = await conn.query(
    `SELECT started_at AS startedAt, ended_at AS endedAt, paused_seconds AS pausedSeconds
     FROM \`Session\`
     WHERE user_id = ? AND status <> 'active'
       AND started_at >= CAST(? AS DATE) - INTERVAL 1 DAY
       AND started_at <  CAST(? AS DATE) + INTERVAL 2 DAY`,
    [userId, date, date],
  );
  return rows;
}
