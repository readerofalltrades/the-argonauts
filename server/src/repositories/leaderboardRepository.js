import { pool } from '../db/pool.js';
import { withTransaction } from '../db/withTransaction.js';

export async function findSeasons() {
  const [rows] = await pool.query(
    `SELECT CAST(season_id AS CHAR) AS seasonId, name, status
     FROM \`Season\`
     ORDER BY season_id DESC`,
  );

  return rows;
}

// Points that have not been revoked, from every kind of session, added up per member.
const LIVE_SCORES = `
  SELECT user_id, SUM(points) AS points
  FROM \`ScoreRecord\`
  WHERE counts_for_leaderboard = 1 AND revoked_at IS NULL`;

// The ranking is calculated first and filtered afterwards,
// so the friends view keeps everyone's global rank.
async function findRanked(source, params, userId, friendsOnly) {
  const friendFilter = friendsOnly
    ? `WHERE r.user_id = ?
         OR EXISTS (
           SELECT 1 FROM \`Friendship\` AS f
           WHERE f.status = 'accepted'
             AND ((f.requester_id = ? AND f.receiver_id = r.user_id)
               OR (f.receiver_id = ? AND f.requester_id = r.user_id))
         )`
    : '';

  const [rows] = await pool.query(
    `SELECT
       CAST(r.user_id AS CHAR) AS userId,
       u.display_name AS displayName,
       u.avatar_url AS avatarUrl,
       r.points,
       r.position
     FROM (${source}) AS r
     JOIN \`User\` AS u ON u.user_id = r.user_id
     ${friendFilter}
     ORDER BY r.position, u.display_name
     LIMIT 100`,
    friendsOnly ? [...params, userId, userId, userId] : params,
  );

  return rows.map((row) => ({ ...row, points: Number(row.points) }));
}

const seasonRanks = (seasonSql) => `
  SELECT user_id, points, RANK() OVER (ORDER BY points DESC) AS position
  FROM (${LIVE_SCORES} AND season_id = ${seasonSql} GROUP BY user_id) AS totals`;

export function findSeasonStandings(seasonId, userId, friendsOnly) {
  return findRanked(seasonRanks('?'), [seasonId], userId, friendsOnly);
}

// Filter after ranking, without the public leaderboard's 100-member limit.
export async function findCurrentRank(userId) {
  const [[row]] = await pool.query(
    `SELECT position FROM (${seasonRanks("(SELECT season_id FROM Season WHERE status = 'active')")}) AS ranked
     WHERE user_id = ?`,
    [userId],
  );
  return row ? Number(row.position) : null;
}

export function findAllTimeStandings(userId, friendsOnly) {
  const source = `
    SELECT user_id, points, RANK() OVER (ORDER BY points DESC) AS position
    FROM (${LIVE_SCORES} GROUP BY user_id) AS totals`;

  return findRanked(source, [], userId, friendsOnly);
}

// Closed seasons are read from the saved snapshot.
export function findArchivedStandings(seasonId, userId, friendsOnly) {
  const source = `
    SELECT user_id, final_score AS points, final_rank AS position
    FROM \`LeaderboardEntry\`
    WHERE season_id = ?`;

  return findRanked(source, [seasonId], userId, friendsOnly);
}

// Save the final ranking, close the season and open the next one, all or nothing.
export function closeActiveSeason(nextName) {
  return withTransaction(async (conn) => {
    const [[season]] = await conn.query(
      "SELECT season_id AS seasonId FROM `Season` WHERE status = 'active' FOR UPDATE",
    );
    if (!season) return false;

    await conn.query(
      `INSERT INTO \`LeaderboardEntry\` (season_id, user_id, final_score, final_rank)
       SELECT ?, user_id, points, RANK() OVER (ORDER BY points DESC)
       FROM (${LIVE_SCORES} AND season_id = ? GROUP BY user_id) AS totals`,
      [season.seasonId, season.seasonId],
    );
    await conn.query(
      "UPDATE `Season` SET status = 'closed', end_at = UTC_TIMESTAMP() WHERE season_id = ?",
      [season.seasonId],
    );
    await conn.query(
      "INSERT INTO `Season` (name, start_at, status) VALUES (?, UTC_TIMESTAMP(), 'active')",
      [nextName],
    );
    return true;
  });
}
