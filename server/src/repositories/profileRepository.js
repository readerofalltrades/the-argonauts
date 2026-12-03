import { pool } from '../db/pool.js';

export async function findRecentSessions(userId) {
  const [rows] = await pool.execute(
    `SELECT
       CAST(f.session_id AS CHAR) AS sessionId,
       e.title AS eventTitle,
       DATE_FORMAT(f.local_date, '%Y-%m-%d') AS localDate,
       f.status,
       f.elapsed_seconds AS elapsedSeconds,
       f.points
     FROM v_session_facts AS f
     JOIN \`Event\` AS e ON e.event_id = f.event_id
     WHERE f.user_id = ?
       AND f.status IN ('completed', 'ended_early')
     ORDER BY f.started_at DESC, f.session_id DESC
     LIMIT 10`,
    [userId],
  );

  return rows;
}

export async function findDailyActivity(userId) {
  const [rows] = await pool.execute(
    `SELECT
       DATE_FORMAT(f.local_date, '%Y-%m-%d') AS localDate,
       COUNT(*) AS sessionCount
     FROM v_session_facts AS f
     WHERE f.user_id = ?
       AND f.status IN ('completed', 'ended_early')
       AND f.local_date BETWEEN
         DATE(UTC_TIMESTAMP() + INTERVAL 6 HOUR) - INTERVAL 364 DAY
         AND DATE(UTC_TIMESTAMP() + INTERVAL 6 HOUR)
     GROUP BY f.local_date
     ORDER BY f.local_date`,
    [userId],
  );

  return rows;
}

export async function findStreak(userId) {
  const [rows] = await pool.execute(
    `SELECT
       current_count AS currentDays,
       longest_count AS longestDays,
       DATE_FORMAT(last_qualifying_date, '%Y-%m-%d') AS lastQualifyingDate
     FROM \`Streak\`
     WHERE user_id = ?`,
    [userId],
  );

  return rows[0] ?? {
    currentDays: 0,
    longestDays: 0,
    lastQualifyingDate: null,
  };
}
