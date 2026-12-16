import { pool } from '../db/pool.js';

// Every rep of a run in order, locked, with whether it was scored already.
export async function findRunReps(conn, userId, runId) {
  const [rows] = await conn.query(
    `SELECT
       CAST(s.session_id AS CHAR) AS sessionId,
       s.rep_total        AS repTotal,
       s.status,
       s.started_at       AS startedAt,
       s.ended_at         AS endedAt,
       s.paused_seconds   AS pausedSeconds,
       s.completion_ratio AS completionRatio,
       EXISTS (SELECT 1 FROM \`ScoreRecord\` r WHERE r.session_id = s.session_id) AS hasScore
     FROM \`Session\` s
     WHERE s.run_id = CAST(? AS UNSIGNED) AND s.user_id = ?
     ORDER BY s.rep_number
     FOR UPDATE OF s`,
    [runId, userId],
  );
  return rows;
}

// The active season. Waits for a season that is being closed, then finds the one opened after it.
export async function findScoringSeason(conn) {
  const [rows] = await conn.query(
    `SELECT CAST(season_id AS CHAR) AS seasonId FROM \`Season\`
     ORDER BY (status = 'active') DESC, season_id DESC
     LIMIT 1
     FOR SHARE`,
  );
  return rows[0]?.seasonId ?? null;
}

// EXP stays 0 until the conversion from score is decided.
export async function insertScore(conn, { userId, sessionId, seasonId, points, completionRatio }) {
  await conn.query(
    `INSERT INTO \`ScoreRecord\`
       (user_id, session_id, season_id, points, exp_awarded, completion_ratio, counts_for_leaderboard)
     VALUES (?, CAST(? AS UNSIGNED), CAST(? AS UNSIGNED), ?, 0, ?, 1)`,
    [userId, sessionId, seasonId, points, completionRatio],
  );
}

// Includes scores whose session was deleted; leaves out revoked ones.
export async function findTotalScore(userId) {
  const [[row]] = await pool.query(
    'SELECT COALESCE(SUM(points), 0) AS total FROM `ScoreRecord` WHERE user_id = ? AND revoked_at IS NULL',
    [userId],
  );
  return Number(row.total);
}
