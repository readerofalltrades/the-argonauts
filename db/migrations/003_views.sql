-- 003_views.sql — views.
-- DRAFT: contains only Kishan's views (events, calendar, session facts, invariant check).
-- Sudip's and Nabil's views get appended below when their schemas are locked.
-- Dhaka is UTC+6 with no DST, so a fixed offset is used instead of loading MySQL timezone tables.
-- This offset must stay in step with the single Asia/Dhaka constant in server/src/config.

-- Browse + Home. Phase is derived at read time, never stored.
CREATE OR REPLACE VIEW `v_event_list` AS
SELECT e.event_id, e.title, e.objective, e.status, e.start_at, e.end_at, e.archived_at, e.created_at, e.updated_at,
       e.creator_user_id, u.display_name AS creator_name,
       e.event_type_id, t.name AS event_type,
       (SELECT COUNT(*) FROM `EventParticipant` p
         WHERE p.event_id = e.event_id AND p.participation_status = 'joined') AS participant_count,
       CASE
         WHEN e.archived_at IS NOT NULL THEN 'archived'
         WHEN e.status = 'draft'        THEN 'draft'
         WHEN e.status = 'closed'       THEN 'ended'
         WHEN UTC_TIMESTAMP() < e.start_at THEN 'upcoming'
         WHEN e.end_at IS NOT NULL AND UTC_TIMESTAMP() >= e.end_at THEN 'ended'
         ELSE 'ongoing'
       END AS phase
FROM `Event` e
JOIN `EventType` t ON t.event_type_id = e.event_type_id
JOIN `User` u      ON u.user_id = e.creator_user_id;

-- One shape for FullCalendar. Linked entries show only while the user is still joined and the event is not archived.
-- Query with: WHERE user_id = ? AND start_at < :range_end AND COALESCE(end_at, start_at) >= :range_start
CREATE OR REPLACE VIEW `v_calendar_items` AS
SELECT ce.calendar_entry_id, ce.user_id, 'personal' AS kind, NULL AS event_id,
       ce.title, ce.description, ce.start_at, ce.end_at, ce.reminder_offset_min,
       CASE WHEN ce.reminder_offset_min IS NULL THEN NULL
            ELSE ce.start_at - INTERVAL ce.reminder_offset_min MINUTE END AS reminder_at
FROM `CalendarEntry` ce
WHERE ce.event_id IS NULL
UNION ALL
SELECT ce.calendar_entry_id, ce.user_id, 'event' AS kind, e.event_id,
       e.title, ce.description, e.start_at, e.end_at, ce.reminder_offset_min,
       CASE WHEN ce.reminder_offset_min IS NULL THEN NULL
            ELSE e.start_at - INTERVAL ce.reminder_offset_min MINUTE END AS reminder_at
FROM `CalendarEntry` ce
JOIN `Event` e            ON e.event_id = ce.event_id AND e.archived_at IS NULL
JOIN `EventParticipant` p ON p.event_id = ce.event_id AND p.user_id = ce.user_id
                         AND p.participation_status = 'joined'
WHERE ce.event_id IS NOT NULL;

-- One row per session: the shared base for Personal Statistics, the Journal and leaderboard checks.
-- Revoked scores count as 0 points/EXP. local_* columns are Asia/Dhaka (day = day the session STARTED).
CREATE OR REPLACE VIEW `v_session_facts` AS
SELECT s.session_id, s.user_id, s.event_id, t.name AS event_type, s.status, s.tag,
       s.started_at, s.ended_at, s.planned_seconds, s.completion_ratio,
       CASE WHEN s.completion_ratio IS NULL THEN NULL
            ELSE ROUND(s.completion_ratio * s.planned_seconds) END       AS elapsed_seconds,
       DATE(s.started_at + INTERVAL 6 HOUR)                              AS local_date,
       HOUR(s.started_at + INTERVAL 6 HOUR)                              AS local_hour,
       WEEKDAY(s.started_at + INTERVAL 6 HOUR)                           AS local_weekday,  -- 0 = Monday
       sr.score_record_id, sr.season_id, sr.counts_for_leaderboard,
       (sr.score_record_id IS NOT NULL AND sr.revoked_at IS NULL)        AS has_active_score,
       (sr.revoked_at IS NOT NULL)                                       AS is_revoked,
       CASE WHEN sr.score_record_id IS NOT NULL AND sr.revoked_at IS NULL THEN sr.points      ELSE 0 END AS points,
       CASE WHEN sr.score_record_id IS NOT NULL AND sr.revoked_at IS NULL THEN sr.exp_awarded ELSE 0 END AS exp_awarded
FROM `Session` s
JOIN `Event` e      ON e.event_id = s.event_id
JOIN `EventType` t  ON t.event_type_id = e.event_type_id
LEFT JOIN `ScoreRecord` sr ON sr.session_id = s.session_id;

-- Existence rules that insert-time triggers cannot enforce (child rows arrive after the Event row).
-- Must return ZERO rows; the service transaction guarantees it and tests assert it.
CREATE OR REPLACE VIEW `v_event_invariant_violations` AS
SELECT e.event_id, 'general_missing_config' AS problem
FROM `Event` e JOIN `EventType` t ON t.event_type_id = e.event_type_id
WHERE t.name = 'general'
  AND NOT EXISTS (SELECT 1 FROM `GeneralEventConfig` g WHERE g.event_id = e.event_id)
UNION ALL
SELECT e.event_id, 'personal_missing_duration'
FROM `Event` e JOIN `EventType` t ON t.event_type_id = e.event_type_id
WHERE t.name = 'personal'
  AND NOT EXISTS (SELECT 1 FROM `ScoreCategory` c WHERE c.event_id = e.event_id AND c.category = 'duration')
UNION ALL
SELECT e.event_id, 'personal_creator_not_participant'
FROM `Event` e JOIN `EventType` t ON t.event_type_id = e.event_type_id
WHERE t.name = 'personal'
  AND NOT EXISTS (SELECT 1 FROM `EventParticipant` p WHERE p.event_id = e.event_id AND p.user_id = e.creator_user_id);
