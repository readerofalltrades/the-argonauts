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

export async function findStatisticsSummary(userId, days, today) {
  const [rows] = await pool.execute(
    `SELECT
       COUNT(*) AS sessionCount,
       COALESCE(SUM(f.elapsed_seconds), 0) AS timeLoggedSeconds,
       AVG(f.status = 'completed') AS completionRate
     FROM v_session_facts AS f
     WHERE f.user_id = ?
       AND f.status IN ('completed', 'ended_early')
       AND f.local_date BETWEEN CAST(? AS DATE) - INTERVAL ? DAY AND CAST(? AS DATE)`,
    [userId, today, days - 1, today],
  );

  const row = rows[0];

  return {
    sessionCount: Number(row.sessionCount),
    timeLoggedSeconds: Number(row.timeLoggedSeconds),
    completionRate: row.completionRate === null ? null : Number(row.completionRate),
  };
}

export async function findStatisticsHistory(userId, days, today) {
  const [rows] = await pool.execute(
    `WITH RECURSIVE date_range AS (
       SELECT CAST(? AS DATE) - INTERVAL ? DAY AS local_date

       UNION ALL

       SELECT local_date + INTERVAL 1 DAY
       FROM date_range
       WHERE local_date < CAST(? AS DATE)
     ),
     daily_activity AS (
       SELECT f.local_date,
              SUM(f.exp_awarded) AS exp_earned
       FROM v_session_facts AS f
       WHERE f.user_id = ?
         AND f.status IN ('completed', 'ended_early')
         AND f.local_date BETWEEN
           (SELECT MIN(local_date) FROM date_range)
           AND (SELECT MAX(local_date) FROM date_range)
       GROUP BY f.local_date
     )
     SELECT DATE_FORMAT(d.local_date, '%Y-%m-%d') AS localDate,
            SUM(COALESCE(a.exp_earned, 0)) OVER (
              ORDER BY d.local_date
              ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
            ) AS cumulativeExp
     FROM date_range AS d
     LEFT JOIN daily_activity AS a ON a.local_date = d.local_date
     ORDER BY d.local_date`,
    [today, days - 1, today, userId],
  );

  return rows.map(({ localDate, cumulativeExp }) => ({
    localDate,
    cumulativeExp: Number(cumulativeExp),
  }));
}

export async function findStatisticsBreakdowns(userId, days, today) {
  const filter = `
    FROM v_session_facts AS f
    WHERE f.user_id = ?
      AND f.status IN ('completed', 'ended_early')
      AND f.local_date BETWEEN CAST(? AS DATE) - INTERVAL ? DAY AND CAST(? AS DATE)
  `;
  const params = [userId, today, days - 1, today];

  const [[eventTypeRows], [weekdayHourRows]] = await Promise.all([
    pool.execute(
      `SELECT IF(f.event_id <=> ${TIMER_EVENT_ID}, 'focus', f.event_type) AS eventType,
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
    byEventType: eventTypeRows.map(({ eventType, sessionCount }) => ({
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
