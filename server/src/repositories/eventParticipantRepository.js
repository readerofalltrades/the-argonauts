import { pool } from '../db/pool.js';

// Phase comes from Kishan's v_event_list (upcoming / ongoing / ended / archived / draft).
export async function findEventPhase(eventId, conn = pool) {
  const [rows] = await conn.query('SELECT phase FROM v_event_list WHERE event_id = ?', [eventId]);
  return rows[0]?.phase ?? null;
}

// Join, or re-join after leaving. One row per (event, user) is guaranteed by uq_participant_event_user.
export async function joinEvent(eventId, userId, conn = pool) {
  await conn.query(
    `INSERT INTO \`EventParticipant\` (event_id, user_id) VALUES (?, ?)
     ON DUPLICATE KEY UPDATE participation_status = 'joined'`,
    [eventId, userId],
  );
}
