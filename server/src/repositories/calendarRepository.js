import { pool } from '../db/pool.js';

export async function findCalendarItems(userId, from, to) {
  const [rows] = await pool.execute(
    `SELECT
       CAST(calendar_entry_id AS CHAR) AS itemId,
       kind,
       CAST(event_id AS CHAR) AS eventId,
       title,
       description,
       start_at AS startAt,
       end_at AS endAt,
       reminder_offset_min AS reminderOffsetMinutes,
       reminder_at AS reminderAt
     FROM v_calendar_items
     WHERE user_id = ?
       AND start_at < DATE_SUB(CAST(? AS DATETIME), INTERVAL 6 HOUR)
       AND end_at > DATE_SUB(CAST(? AS DATETIME), INTERVAL 6 HOUR)
     ORDER BY start_at, calendar_entry_id`,
    [userId, to, from],
  );

  return rows;
}

export async function createPersonalCalendarItem(userId, item) {
  await pool.execute(
    `INSERT INTO \`CalendarEntry\`
       (user_id, title, description, start_at, end_at, reminder_offset_min)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      userId,
      item.title,
      item.description,
      item.startAt,
      item.endAt,
      item.reminderOffsetMinutes,
    ],
  );
}

export async function updatePersonalCalendarItem(userId, itemId, item) {
  const [result] = await pool.execute(
    `UPDATE \`CalendarEntry\`
     SET title = ?,
         description = ?,
         start_at = ?,
         end_at = ?,
         reminder_offset_min = ?
     WHERE calendar_entry_id = CAST(? AS UNSIGNED)
       AND user_id = ?
       AND event_id IS NULL`,
    [
      item.title,
      item.description,
      item.startAt,
      item.endAt,
      item.reminderOffsetMinutes,
      itemId,
      userId,
    ],
  );

  return result.affectedRows > 0;
}

export async function deleteCalendarItem(userId, itemId) {
  const [result] = await pool.execute(
    `DELETE FROM \`CalendarEntry\`
     WHERE calendar_entry_id = CAST(? AS UNSIGNED)
       AND user_id = ?`,
    [itemId, userId],
  );

  return result.affectedRows > 0;
}

export async function findLinkableEvents(userId) {
  const [rows] = await pool.execute(
    `SELECT CAST(e.event_id AS CHAR) AS eventId,
            e.title,
            e.start_at AS startAt,
            e.end_at AS endAt
     FROM EventParticipant AS p
     JOIN \`Event\` AS e ON e.event_id = p.event_id
     WHERE p.user_id = ?
       AND p.participation_status = 'joined'
       AND e.archived_at IS NULL
       AND e.end_at IS NOT NULL
       AND NOT EXISTS (
         SELECT 1
         FROM CalendarEntry AS ce
         WHERE ce.user_id = p.user_id
           AND ce.event_id = e.event_id
       )
     ORDER BY e.start_at, e.event_id`,
    [userId],
  );

  return rows;
}

export async function linkCalendarEvent(userId, eventId, reminderOffsetMinutes) {
  const [result] = await pool.execute(
    `INSERT INTO CalendarEntry (user_id, event_id, reminder_offset_min)
     SELECT p.user_id, e.event_id, ?
     FROM EventParticipant AS p
     JOIN \`Event\` AS e ON e.event_id = p.event_id
     WHERE p.user_id = ?
       AND e.event_id = CAST(? AS UNSIGNED)
       AND p.participation_status = 'joined'
       AND e.archived_at IS NULL
       AND e.end_at IS NOT NULL`,
    [reminderOffsetMinutes, userId, eventId],
  );

  return result.affectedRows > 0;
}

export async function findDueCalendarReminders(userId) {
  const [rows] = await pool.execute(
    `SELECT
       CAST(calendar_entry_id AS CHAR) AS itemId,
       kind,
       title,
       start_at AS startAt,
       reminder_at AS reminderAt
     FROM v_calendar_items
     WHERE user_id = ?
       AND reminder_at <= UTC_TIMESTAMP()
       AND start_at > UTC_TIMESTAMP() - INTERVAL 2 MINUTE
     ORDER BY start_at, calendar_entry_id`,
    [userId],
  );

  return rows;
}

export async function updateLinkedCalendarReminder(userId, itemId, minutes) {
  const [result] = await pool.execute(
    `UPDATE \`CalendarEntry\`
     SET reminder_offset_min = ?
     WHERE calendar_entry_id = CAST(? AS UNSIGNED)
       AND user_id = ?
       AND event_id IS NOT NULL`,
    [minutes, itemId, userId],
  );

  return result.affectedRows > 0;
}
