import { pool } from '../db/pool.js';
import { getConfigValue } from './configRepository.js';
import { withTransaction } from '../db/withTransaction.js';
import { joinEvent } from './eventParticipantRepository.js';

const visibleEventsQuery = `
  SELECT
    CAST(e.event_id AS CHAR) AS eventId,
    e.event_type AS eventType,
    e.title,
    e.objective,
    e.status,
    e.phase,
    e.start_at AS startAt,
    e.end_at AS endAt,
    e.creator_name AS creatorName,
    e.participant_count AS participantCount,
    (e.creator_user_id = CAST(? AS UNSIGNED)) AS isCreator,
    (p.user_id IS NOT NULL) AS isJoined
  FROM v_event_list e
  LEFT JOIN \`EventParticipant\` p
    ON p.event_id = e.event_id
    AND p.user_id = CAST(? AS UNSIGNED)
    AND p.participation_status = 'joined'
  WHERE (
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
    [userId, userId, userId],
  );

  return rows.map(toEvent);
}

export async function findVisibleEventById(userId, eventId) {
  const [rows] = await pool.execute(
    `${visibleEventsQuery} AND e.event_id = CAST(? AS UNSIGNED)`,
    [userId, userId, userId, eventId],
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

    const timerEventId = await getConfigValue('pomodoro.event_id');

    return {
      ...event,
      isTimerEvent: timerEventId != null && String(timerEventId) === event.eventId,
      rules: config?.rules ?? null,
      scoring: {
        mode: config?.scoring?.duration_mode ?? 'fixed',
        options: config?.scoring?.duration_tiers ?? [],
      },
    };
  }

  const [categoryResult, presets] = await Promise.all([
    pool.execute(
      `SELECT category, option_key AS optionKey
       FROM \`ScoreCategory\`
       WHERE event_id = CAST(? AS UNSIGNED)`,
      [eventId],
    ),
    getConfigValue('scoring.categories'),
  ]);

  const [categories] = categoryResult;
  const durationKey = categories.find(({ category }) => category === 'duration')?.optionKey;
  const difficultyKey = categories.find(({ category }) => category === 'difficulty')?.optionKey;
  const duration = presets?.duration?.[durationKey];
  const difficulty = presets?.difficulty?.[difficultyKey];

  return {
    ...event,
    rules: null,
    scoring: {
      mode: 'fixed',
      options: duration
        ? [{ key: durationKey, minutes: duration.minutes, points: duration.points }]
        : [],
      difficultyKey: difficultyKey ?? null,
      difficultyMultiplier: difficulty?.multiplier ?? null,
    },
  };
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

    if (
      !event ||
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
  const minExp = await getConfigValue('events.min_exp_to_create', conn) ?? 50;
  const presets = await getConfigValue('scoring.categories', conn) ?? {};
  const isAdmin = user.role === 'admin';

  return {
    minExp,
    canCreateGeneral: isAdmin,
    canCreatePersonal: isAdmin || user.exp >= minExp,
    durationPresets: presets.duration ?? {},
    difficultyPresets: presets.difficulty ?? {},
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

    const durationKeys = isGeneral
      ? [...new Set(input.durationKeys)]
      : [input.durationKey];

    if (durationKeys.some((key) => !Object.hasOwn(options.durationPresets, key))) {
      return { error: 'invalid_duration_preset' };
    }

    if (
      !isGeneral &&
      input.difficultyKey &&
      !Object.hasOwn(options.difficultyPresets, input.difficultyKey)
    ) {
      return { error: 'invalid_difficulty_preset' };
    }

    const [result] = await conn.execute(
      `INSERT INTO \`Event\`
         (creator_user_id, event_type_id, title, objective, status, start_at, end_at)
       SELECT CAST(? AS UNSIGNED), event_type_id, ?, ?, ?, ?, ?
       FROM \`EventType\`
       WHERE name = ?`,
      [
        user.user_id,
        input.title,
        input.objective || null,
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
      await conn.execute(
        `INSERT INTO \`ScoreCategory\` (event_id, category, option_key)
         VALUES (CAST(? AS UNSIGNED), 'duration', ?)`,
        [eventId, input.durationKey],
      );

      if (input.difficultyKey) {
        await conn.execute(
          `INSERT INTO \`ScoreCategory\` (event_id, category, option_key)
           VALUES (CAST(? AS UNSIGNED), 'difficulty', ?)`,
          [eventId, input.difficultyKey],
        );
      }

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
              archived_at AS archivedAt,
              start_at <= UTC_TIMESTAMP() AS hasStarted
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

    // A title/objective edit is also allowed after a personal event starts.
    if (!input.eventType) {
      await conn.execute(
        `UPDATE \`Event\`
         SET title = ?, objective = ?
         WHERE event_id = CAST(? AS UNSIGNED)`,
        [input.title, input.objective || null, eventId],
      );

      return { eventId };
    }

    if (input.eventType !== eventType) {
      return { error: 'event_type_mismatch' };
    }

    if (!isGeneral && event.hasStarted) {
      return { error: 'event_schedule_locked' };
    }

    const { durationPresets, difficultyPresets } =
      await getEventCreationOptions(user, conn);

    const durationKeys = isGeneral
      ? [...new Set(input.durationKeys)]
      : [input.durationKey];

    if (durationKeys.some((key) => !Object.hasOwn(durationPresets, key))) {
      return { error: 'invalid_duration_preset' };
    }

    if (
      !isGeneral &&
      input.difficultyKey &&
      !Object.hasOwn(difficultyPresets, input.difficultyKey)
    ) {
      return { error: 'invalid_difficulty_preset' };
    }

    await conn.execute(
      `UPDATE \`Event\`
       SET title = ?, objective = ?, start_at = ?, end_at = ?,
           status = CASE WHEN status = 'closed' THEN status ELSE ? END
       WHERE event_id = CAST(? AS UNSIGNED)`,
      [
        input.title,
        input.objective || null,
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
    } else {
      await conn.execute(
        'DELETE FROM `ScoreCategory` WHERE event_id = CAST(? AS UNSIGNED)',
        [eventId],
      );

      await conn.execute(
        `INSERT INTO \`ScoreCategory\` (event_id, category, option_key)
         VALUES (CAST(? AS UNSIGNED), 'duration', ?)`,
        [eventId, input.durationKey],
      );

      if (input.difficultyKey) {
        await conn.execute(
          `INSERT INTO \`ScoreCategory\` (event_id, category, option_key)
           VALUES (CAST(? AS UNSIGNED), 'difficulty', ?)`,
          [eventId, input.difficultyKey],
        );
      }
    }

    return { eventId };
  });
}
