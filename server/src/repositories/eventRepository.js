import { lockUserPresets } from './timerPresetRepository.js';
import { generalEditError } from '../services/eventRules.js';
import { pool } from '../db/pool.js';
import { TIMER_EVENT_ID, getConfigValue } from './configRepository.js';
import { withTransaction } from '../db/withTransaction.js';
import { joinEvent } from './eventParticipantRepository.js';

const visibleEventsQuery = `
  SELECT
    CAST(e.event_id AS CHAR) AS eventId,
    e.event_type AS eventType,
    e.title,
    e.objective,
    g.goal_minutes AS goalMinutes,
    COALESCE(w.logged_seconds, 0) AS loggedSeconds,
    COALESCE(w.session_count, 0) AS sessionCount,
    COALESCE(w.completed_count, 0) AS completedSessionCount,
    e.status,
    e.phase,
    e.start_at AS startAt,
    e.end_at AS endAt,
    e.creator_name AS creatorName,
    e.participant_count AS participantCount,
    (e.creator_user_id = CAST(? AS UNSIGNED)) AS isCreator,
    (COALESCE(p.participation_status = 'joined', 0)) AS isJoined
  FROM v_event_list e
  JOIN \`Event\` g ON g.event_id = e.event_id
  LEFT JOIN v_member_event_work w
    ON w.event_id = e.event_id AND w.user_id = CAST(? AS UNSIGNED)
  LEFT JOIN \`EventParticipant\` p
    ON p.event_id = e.event_id
    AND p.user_id = CAST(? AS UNSIGNED)
  WHERE NOT (e.event_id <=> ${TIMER_EVENT_ID}) AND (
    e.creator_user_id = CAST(? AS UNSIGNED)
    OR (
      e.event_type = 'general'
      AND (
        CAST(e.phase AS BINARY) IN (_binary'upcoming', _binary'ongoing', _binary'ended')
        OR (CAST(e.phase AS BINARY) = _binary'archived' AND p.user_id IS NOT NULL)
      )
    )
  )
`;

function toEvent(row) {
  return {
    ...row,
    participantCount: Number(row.participantCount),
    loggedSeconds: Number(row.loggedSeconds),
    sessionCount: Number(row.sessionCount),
    completedSessionCount: Number(row.completedSessionCount),
    isCreator: Boolean(row.isCreator),
    isJoined: Boolean(row.isJoined),
  };
}

export async function findVisibleEvents(userId) {
  const [rows] = await pool.execute(
    `${visibleEventsQuery}
     ORDER BY
       CASE CAST(e.phase AS BINARY)
         WHEN _binary'ongoing' THEN 0
         WHEN _binary'upcoming' THEN 1
         WHEN _binary'ended' THEN 2
         WHEN _binary'draft' THEN 3
         ELSE 4
       END,
       CASE WHEN CAST(e.phase AS BINARY) = _binary'ongoing' THEN e.end_at IS NULL END,
       CASE WHEN CAST(e.phase AS BINARY) = _binary'ongoing' THEN e.end_at END,
       CASE WHEN CAST(e.phase AS BINARY) = _binary'upcoming' THEN e.start_at END,
       CASE WHEN CAST(e.phase AS BINARY) = _binary'ended' THEN COALESCE(e.end_at, e.updated_at) END DESC,
       e.created_at DESC,
       e.event_id`,
    [userId, userId, userId, userId],
  );

  return rows.map(toEvent);
}

export async function findOngoingPlans(userId, conn = pool) {
  const [rows] = await conn.execute(
    `SELECT CAST(event_id AS CHAR) AS eventId, title, event_type AS eventType, end_at AS deadline
     FROM v_timer_eligible_events
     WHERE user_id = CAST(? AS UNSIGNED)
     ORDER BY end_at, event_id`,
    [userId],
  );
  return rows;
}

// One query checks access and returns only current members' public fields.
// LEFT JOIN distinguishes an empty organizer list from a hidden event.
export async function findEventParticipants(userId, eventId) {
  const [rows] = await pool.execute(
    `SELECT u.display_name AS displayName, u.avatar_url AS avatarUrl
     FROM v_event_list e
     LEFT JOIN EventParticipant viewer
       ON viewer.event_id = e.event_id AND viewer.user_id = CAST(? AS UNSIGNED)
       AND viewer.participation_status = 'joined'
     LEFT JOIN EventParticipant member_row
       ON member_row.event_id = e.event_id AND member_row.participation_status = 'joined'
     LEFT JOIN \`User\` u ON u.user_id = member_row.user_id
     WHERE e.event_id = CAST(? AS UNSIGNED) AND e.event_type = 'general'
       AND NOT (e.event_id <=> ${TIMER_EVENT_ID})
       AND (e.creator_user_id = CAST(? AS UNSIGNED)
         OR (viewer.user_id IS NOT NULL AND e.status <> 'draft'))
     ORDER BY u.display_name, u.user_id`,
    [userId, eventId, userId],
  );
  return rows.length ? rows.filter(row => row.displayName != null) : null;
}

export async function findVisibleEventById(userId, eventId) {
  const [rows] = await pool.execute(
    `${visibleEventsQuery} AND e.event_id = CAST(? AS UNSIGNED)`,
    [userId, userId, userId, userId, eventId],
  );

  if (rows.length === 0) {
    return null;
  }

  return toEvent(rows[0]);
}

// A locking read avoids stale eligibility when an organizer edits or removes
// the event while another member starts a timer.
export async function lockEligiblePlan(userId, eventId, conn) {
  const [[plan]] = await conn.query(
    `SELECT e.title FROM \`Event\` e
     JOIN EventParticipant p ON p.event_id = e.event_id
     JOIN EventType t ON t.event_type_id = e.event_type_id
     WHERE e.event_id = CAST(? AS UNSIGNED) AND p.user_id = ?
       AND p.participation_status = 'joined' AND e.status = 'active'
       AND e.archived_at IS NULL AND e.start_at <= UTC_TIMESTAMP() AND e.end_at > UTC_TIMESTAMP()
       AND (t.name = 'general' OR (t.name = 'personal' AND e.creator_user_id = p.user_id))
       AND NOT (e.event_id <=> ${TIMER_EVENT_ID})
     FOR SHARE OF e, p`,
    [eventId, userId],
  );
  return plan;
}

async function hasOpenRun(conn, eventId, userId = null) {
  const [[row]] = await conn.query(
    `SELECT 1 FROM v_open_event_runs WHERE event_id = CAST(? AS UNSIGNED)
     ${userId == null ? '' : 'AND user_id = ?'} LIMIT 1`,
    userId == null ? [eventId] : [eventId, userId],
  );
  return Boolean(row);
}

export async function changeGeneralEventMembership(userId, eventId, shouldJoin) {
  return withTransaction(async (conn) => {
    await lockUserPresets(userId, conn);
    const [[lockedEvent]] = await conn.execute(
      `SELECT event_id
       FROM \`Event\`
       WHERE event_id = CAST(? AS UNSIGNED)
       FOR UPDATE`,
      [eventId],
    );

    if (!lockedEvent) {
      return 'event_not_found';
    }

    const [[event]] = await conn.execute(
      `SELECT event_type AS eventType, phase
       FROM v_event_list
       WHERE event_id = CAST(? AS UNSIGNED)`,
      [eventId],
    );

    const timerEventId = await getConfigValue('pomodoro.event_id', conn);

    if (
      !event ||
      String(timerEventId) === eventId ||
      event.eventType !== 'general' ||
      event.phase === 'draft' ||
      event.phase === 'archived'
    ) {
      return 'event_not_found';
    }

    if (!shouldJoin && await hasOpenRun(conn, eventId, userId)) return 'run_in_progress';
    if (shouldJoin) {
      if (event.phase !== 'upcoming' && event.phase !== 'ongoing') {
        return 'event_not_joinable';
      }

      await joinEvent(eventId, userId, conn);
    } else {
      await conn.execute(
        `UPDATE \`EventParticipant\`
         SET participation_status = 'left'
         WHERE event_id = CAST(? AS UNSIGNED)
           AND user_id = CAST(? AS UNSIGNED)`,
        [eventId, userId],
      );
    }

    return null;
  });
}

export async function getEventCreationOptions(user, conn = pool) {
  const minExp = await getConfigValue('events.min_exp_to_create', conn) ?? 0;
  const isAdmin = user.role === 'admin';

  return {
    minExp,
    canCreateGeneral: isAdmin,
    canCreatePersonal: isAdmin || user.exp >= minExp,
  };
}

export async function createEvent(user, input) {
  return withTransaction(async (conn) => {
    const options = await getEventCreationOptions(user, conn);
    const isGeneral = input.eventType === 'general';

    if (isGeneral && !options.canCreateGeneral) {
      return { error: 'admin_required' };
    }

    if (!isGeneral && !options.canCreatePersonal) {
      return { error: 'insufficient_exp', minExp: options.minExp };
    }

    const [result] = await conn.execute(
      `INSERT INTO \`Event\`
         (creator_user_id, event_type_id, title, objective, goal_minutes, status, start_at, end_at)
       SELECT CAST(? AS UNSIGNED), event_type_id, ?, ?, ?, ?, ?, ?
       FROM \`EventType\`
       WHERE name = ?`,
      [
        user.user_id,
        input.title,
        input.objective || null,
        isGeneral ? null : input.goalMinutes,
        isGeneral ? input.status : 'active',
        new Date(input.startAt),
        input.endAt ? new Date(input.endAt) : null,
        input.eventType,
      ],
    );

    if (result.affectedRows === 0) {
      return { error: 'event_type_unavailable' };
    }

    const [[{ eventId }]] = await conn.query(
      'SELECT CAST(LAST_INSERT_ID() AS CHAR) AS eventId',
    );

    if (isGeneral) {
      await conn.execute(
        `INSERT INTO \`GeneralEventConfig\` (event_id, scoring_conf)
         VALUES (CAST(? AS UNSIGNED), JSON_OBJECT('duration_mode', 'user_defined'))`,
        [eventId],
      );
    } else {
      await joinEvent(eventId, user.user_id, conn);
    }

    return { eventId };
  });
}

export async function removeEvent(user, eventId) {
  return withTransaction(async (conn) => {
    const [[event]] = await conn.execute(
      `SELECT CAST(creator_user_id AS CHAR) AS creatorId, had_deleted_work AS deletedWork, archived_at AS archivedAt
       FROM \`Event\`
       WHERE event_id = CAST(? AS UNSIGNED)
       FOR UPDATE`,
      [eventId],
    );

    if (!event || event.creatorId !== String(user.user_id)) {
      return { error: 'event_not_found' };
    }

    const timerEventId = await getConfigValue('pomodoro.event_id', conn);

    if (timerEventId != null && String(timerEventId) === eventId) {
      return { error: 'timer_event_protected' };
    }

    const [[{ eventType }]] = await conn.execute(
      `SELECT event_type AS eventType
       FROM v_event_list
       WHERE event_id = CAST(? AS UNSIGNED)`,
      [eventId],
    );

    if (eventType === 'general' && user.role !== 'admin') {
      return { error: 'admin_required' };
    }

    if (event.archivedAt) {
      return { outcome: 'archived' };
    }

    if (await hasOpenRun(conn, eventId)) return { error: 'run_in_progress' };

    const [[session]] = await conn.execute(
      `SELECT 1 AS hasSession
       FROM \`Session\`
       WHERE event_id = CAST(? AS UNSIGNED)
       LIMIT 1
       FOR UPDATE`,
      [eventId],
    );

    if (session || event.deletedWork) {
      await conn.execute(
        `UPDATE \`Event\`
         SET status = 'closed', archived_at = UTC_TIMESTAMP()
         WHERE event_id = CAST(? AS UNSIGNED)`,
        [eventId],
      );

      return { outcome: 'archived' };
    }

    await conn.execute(
      'DELETE FROM `CalendarEntry` WHERE event_id = CAST(? AS UNSIGNED)',
      [eventId],
    );

    await conn.execute(
      'DELETE FROM `Event` WHERE event_id = CAST(? AS UNSIGNED)',
      [eventId],
    );

    return { outcome: 'deleted' };
  });
}

export async function updateEvent(user, eventId, input) {
  return withTransaction(async (conn) => {
    const [[event]] = await conn.execute(
      `SELECT CAST(creator_user_id AS CHAR) AS creatorId, had_deleted_work AS deletedWork,
              status, start_at AS startAt, end_at AS endAt, archived_at AS archivedAt
       FROM \`Event\`
       WHERE event_id = CAST(? AS UNSIGNED)
       FOR UPDATE`,
      [eventId],
    );

    if (!event || event.creatorId !== String(user.user_id)) {
      return { error: 'event_not_found' };
    }

    if (event.archivedAt) {
      return { error: 'event_archived' };
    }

    const timerEventId = await getConfigValue('pomodoro.event_id', conn);

    if (timerEventId != null && String(timerEventId) === eventId) {
      return { error: 'timer_event_protected' };
    }

    const [[{ eventType }]] = await conn.execute(
      `SELECT event_type AS eventType
       FROM v_event_list
       WHERE event_id = CAST(? AS UNSIGNED)`,
      [eventId],
    );

    const isGeneral = eventType === 'general';

    if (isGeneral && user.role !== 'admin') {
      return { error: 'admin_required' };
    }

    // Do not revive a pending run by extending an already elapsed deadline.
    if (event.endAt && event.endAt <= new Date() && new Date(input.endAt) > event.endAt &&
        await hasOpenRun(conn, eventId)) return { error: 'run_in_progress' };

    if (input.eventType !== eventType) {
      return { error: 'event_type_mismatch' };
    }

    if (isGeneral) {
      const [[history]] = await conn.execute(
        'SELECT session_id FROM `Session` WHERE event_id = CAST(? AS UNSIGNED) LIMIT 1 FOR UPDATE',
        [eventId],
      );
      const error = generalEditError(event, input, Boolean(history || event.deletedWork));
      if (error) return { error };
    }

    await conn.execute(
      `UPDATE \`Event\`
       SET title = ?, objective = ?, goal_minutes = ?, start_at = ?, end_at = ?,
           status = CASE WHEN status = 'closed' THEN status ELSE ? END
       WHERE event_id = CAST(? AS UNSIGNED)`,
      [
        input.title,
        input.objective || null,
        isGeneral ? null : input.goalMinutes,
        new Date(input.startAt),
        input.endAt ? new Date(input.endAt) : null,
        isGeneral ? input.status : 'active',
        eventId,
      ],
    );

    return { eventId };
  });
}
