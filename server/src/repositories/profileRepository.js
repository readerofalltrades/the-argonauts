import { pool } from '../db/pool.js';
import { TIMER_EVENT_ID } from './configRepository.js';

export async function findRecentSessions(userId, { status, limit }) {
  const statuses = status === 'all' ? ['completed', 'ended_early'] : [status];
  // One extra row tells us whether there is more to load.
  const [rows] = await pool.query(
    `SELECT
       CAST(f.session_id AS CHAR) AS sessionId,
       IF(f.event_id <=> ${TIMER_EVENT_ID}, NULL, e.title) AS eventTitle, -- NULL = "Just focus"
       p.name AS sessionName, -- NULL once its timer is deleted
       DATE_FORMAT(f.local_date, '%Y-%m-%d') AS localDate,
       f.started_at AS startedAt, s.rep_number AS roundNumber, s.rep_total AS roundTotal,
       f.status,
       f.elapsed_seconds AS elapsedSeconds
     FROM v_session_facts AS f
     JOIN \`Event\` AS e ON e.event_id = f.event_id
     JOIN \`Session\` AS s ON s.session_id = f.session_id
     LEFT JOIN \`TimerPreset\` AS p ON p.preset_id = s.preset_id
     WHERE f.user_id = ?
       AND f.status IN (?)
     ORDER BY f.started_at DESC, f.session_id DESC
     LIMIT ?`,
    [userId, statuses, limit + 1],
  );

  return { sessions: rows.slice(0, limit), hasMore: rows.length > limit };
}

// `today` is the member's current day, 'YYYY-MM-DD' in their time zone, like the view's local_date.
export async function findDailyActivity(userId, today) {
  const [rows] = await pool.execute(
    `SELECT
       DATE_FORMAT(f.local_date, '%Y-%m-%d') AS localDate,
       COUNT(*) AS sessionCount
     FROM v_session_facts AS f
     WHERE f.user_id = ?
       AND f.status IN ('completed', 'ended_early')
       AND f.local_date BETWEEN CAST(? AS DATE) - INTERVAL 364 DAY AND CAST(? AS DATE)
     GROUP BY f.local_date
     ORDER BY f.local_date`,
    [userId, today, today],
  );

  return rows;
}

export async function countAcceptedFriends(userId) {
  const [[row]] = await pool.execute(
    `SELECT COUNT(*) AS total FROM Friendship
     WHERE status = 'accepted' AND (requester_id = ? OR receiver_id = ?)`,
    [userId, userId],
  );
  return Number(row.total);
}

// All three statistics queries use the same inclusive local dates and session states.
function statisticsRange(userId, days, today) {
  const filter = `
    FROM v_session_facts AS f
    WHERE f.user_id = ?
      AND f.status IN ('completed', 'ended_early')
      AND f.local_date <= CAST(? AS DATE)`;
  if (days === 'all') return { filter, params: [userId, today] };
  return {
    filter: filter + ' AND f.local_date >= CAST(? AS DATE) - INTERVAL ? DAY',
    params: [userId, today, today, days - 1],
  };
}

export async function findStatisticsSummary(userId, days, today) {
  const { filter, params } = statisticsRange(userId, days, today);
  const [rows] = await pool.execute(
    `SELECT
       COUNT(*) AS sessionCount,
       COUNT(DISTINCT f.local_date) AS activeDays,
       COALESCE(SUM(f.elapsed_seconds), 0) AS timeLoggedSeconds,
       AVG(f.status = 'completed') AS completionRate,
       COALESCE(SUM(f.points), 0) AS scoreEarned,
       COALESCE(SUM(CASE WHEN f.local_date = CAST(? AS DATE) THEN f.points END), 0) AS scoreToday
     ${filter}`,
    [today, ...params],
  );

  const row = rows[0];

  return {
    sessionCount: Number(row.sessionCount),
    activeDays: Number(row.activeDays),
    timeLoggedSeconds: Number(row.timeLoggedSeconds),
    completionRate: row.completionRate === null ? null : Number(row.completionRate),
    scoreEarned: Number(row.scoreEarned), // points in the range, streak bonus included
    scoreToday: Number(row.scoreToday), // points for sessions started today, member's time zone
  };
}

export async function findStatisticsBreakdowns(userId, days, today) {
  const { filter, params } = statisticsRange(userId, days, today);
  const [[eventTypeRows], [weekdayHourRows]] = await Promise.all([
    pool.execute(
      `SELECT IF(f.event_id <=> ${TIMER_EVENT_ID}, 'focus', f.event_type) AS eventType,
              COALESCE(SUM(f.elapsed_seconds), 0) AS timeLoggedSeconds,
              COUNT(*) AS sessionCount
       ${filter}
       GROUP BY eventType
       ORDER BY eventType`,
      params,
    ),
    pool.execute(
      `SELECT f.local_weekday AS weekday, f.local_hour AS hour,
              COUNT(*) AS sessionCount
       ${filter}
       GROUP BY f.local_weekday, f.local_hour
       ORDER BY f.local_weekday, f.local_hour`,
      params,
    ),
  ]);

  return {
    byEventType: eventTypeRows.map(({ eventType, sessionCount, timeLoggedSeconds }) => ({
      timeLoggedSeconds: Number(timeLoggedSeconds),
      eventType,
      sessionCount: Number(sessionCount),
    })),
    byWeekdayHour: weekdayHourRows.map(({ weekday, hour, sessionCount }) => ({
      weekday: Number(weekday),
      hour: Number(hour),
      sessionCount: Number(sessionCount),
    })),
  };
}
