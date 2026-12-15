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
    e.status,
    e.phase,
    e.start_at AS startAt,
    e.end_at AS endAt,
    e.creator_name AS creatorName,
    e.participant_count AS participantCount,
    (e.creator_user_id = CAST(? AS UNSIGNED)) AS isCreator,
    (p.user_id IS NOT NULL) AS isJoined
  FROM v_event_list e
  JOIN \`Event\` g ON g.event_id = e.event_id
  LEFT JOIN (
    SELECT event_id, SUM(elapsed_seconds) AS logged_seconds, COUNT(elapsed_seconds) AS session_count
    FROM v_session_facts
    WHERE user_id = CAST(? AS UNSIGNED)
    GROUP BY event_id
  ) w ON w.event_id = e.event_id
  LEFT JOIN \`EventParticipant\` p
    ON p.event_id = e.event_id
    AND p.user_id = CAST(? AS UNSIGNED)
    AND p.participation_status = 'joined'
  WHERE NOT (e.event_id <=> ${TIMER_EVENT_ID}) AND (
    e.creator_user_id = CAST(? AS UNSIGNED)
    OR (
      e.event_type = 'general'
      AND CAST(e.phase AS BINARY) IN (
        _binary'upcoming', _binary'ongoing', _binary'ended'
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
         ELSE 2
       END,
       e.start_at,
       e.event_id`,
    [userId, userId, userId, userId],
  );

  return rows.map(toEvent);
}

// The member's own events that are open right now: what a timer session can be logged for.
export async function findOngoingPlans(userId, conn = pool) {
  const [rows] = await conn.execute(
    `${visibleEventsQuery}
       AND e.event_type = 'personal'
       AND CAST(e.phase AS BINARY) = _binary'ongoing'
     ORDER BY e.end_at, e.event_id`,
    [userId, userId, userId, userId],
  );

  return rows.map(toEvent);
}

export async function findVisibleEventById(userId, eventId) {
  const [rows] = await pool.execute(
    `${visibleEventsQuery} AND e.event_id = CAST(? AS UNSIGNED)`,
    [userId, userId, userId, userId, eventId],
  );

  if (rows.length === 0) {
    return null;
  }

  const event = toEvent(rows[0]);

  if (event.eventType === 'general') {
    const [[config]] = await pool.execute(
      `SELECT event_rules AS rules, scoring_conf AS scoring
       FROM \`GeneralEventConfig\`
       WHERE event_id = CAST(? AS UNSIGNED)`,
      [eventId],
    );

    return {
      ...event,
      rules: config?.rules ?? null,
      scoring: {
        mode: config?.scoring?.duration_mode ?? 'fixed',
        options: config?.scoring?.duration_tiers ?? [],
      },
    };
  }

  return { ...event, rules: null, scoring: null };
}

export async function changeGeneralEventMembership(userId, eventId, shouldJoin) {
  return withTransaction(async (conn) => {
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
  const presets = await getConfigValue('scoring.categories', conn) ?? {};
  const isAdmin = user.role === 'admin';

  return {
    minExp,
    canCreateGeneral: isAdmin,
    canCreatePersonal: isAdmin || user.exp >= minExp,
    durationPresets: presets.duration ?? {},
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

    const durationKeys = isGeneral ? [...new Set(input.durationKeys)] : [];

    if (durationKeys.some((key) => !Object.hasOwn(options.durationPresets, key))) {
      return { error: 'invalid_duration_preset' };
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
      const durationTiers = durationKeys.map((key) => {
        const { minutes, points } = options.durationPresets[key];
        return { key, minutes, points };
      });

      const rules = {};
      if (input.breakMinutes != null) {
        rules.break_minutes = input.breakMinutes;
      }
      if (input.maxSessionsPerDay != null) {
        rules.max_sessions_per_day = input.maxSessionsPerDay;
      }

      await conn.execute(
        `INSERT INTO \`GeneralEventConfig\` (event_id, event_rules, scoring_conf)
         VALUES (CAST(? AS UNSIGNED), ?, ?)`,
        [
          eventId,
          JSON.stringify(rules),
          JSON.stringify({ duration_tiers: durationTiers }),
        ],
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
      `SELECT CAST(creator_user_id AS CHAR) AS creatorId, archived_at AS archivedAt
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

    const [[session]] = await conn.execute(
      `SELECT 1 AS hasSession
       FROM \`Session\`
       WHERE event_id = CAST(? AS UNSIGNED)
       LIMIT 1
       FOR UPDATE`,
      [eventId],
    );

    if (session) {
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
      `SELECT CAST(creator_user_id AS CHAR) AS creatorId,
              archived_at AS archivedAt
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

    if (input.eventType !== eventType) {
      return { error: 'event_type_mismatch' };
    }

    const { durationPresets } = await getEventCreationOptions(user, conn);
    const durationKeys = isGeneral ? [...new Set(input.durationKeys)] : [];

    if (durationKeys.some((key) => !Object.hasOwn(durationPresets, key))) {
      return { error: 'invalid_duration_preset' };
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

    if (isGeneral) {
      const tiers = durationKeys.map((key) => {
        const { minutes, points } = durationPresets[key];
        return { key, minutes, points };
      });

      await conn.execute(
        `UPDATE \`GeneralEventConfig\`
         SET scoring_conf = JSON_SET(scoring_conf, '$.duration_tiers', CAST(? AS JSON)),
             event_rules = JSON_MERGE_PATCH(COALESCE(event_rules, JSON_OBJECT()), CAST(? AS JSON))
         WHERE event_id = CAST(? AS UNSIGNED)`,
        [
          JSON.stringify(tiers),
          JSON.stringify({
            break_minutes: input.breakMinutes ?? null,
            max_sessions_per_day: input.maxSessionsPerDay ?? null,
          }),
          eventId,
        ],
      );
    }

    return { eventId };
  });
}
