-- Read models only. No change to previously published schedules, history or scores.
-- Join on BOTH keys. The API binds user_id from the authenticated session.
CREATE OR REPLACE VIEW v_member_event_work AS
SELECT user_id, event_id,
       COALESCE(SUM(elapsed_seconds), 0) AS logged_seconds,
       COUNT(*) AS session_count,
       SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_count
FROM v_session_facts
WHERE status IN ('completed','ended_early')
GROUP BY user_id, event_id;

-- Just focus has its own timer path. Legacy open-ended events are joinable,
-- but cannot accept timers until the organizer assigns a deadline.
CREATE OR REPLACE VIEW v_timer_eligible_events AS
SELECT p.user_id, e.event_id, e.title, t.name AS event_type, e.end_at
FROM EventParticipant p
JOIN `Event` e ON e.event_id = p.event_id
JOIN EventType t ON t.event_type_id = e.event_type_id
WHERE p.participation_status = 'joined'
  AND e.status = 'active' AND e.archived_at IS NULL
  AND e.start_at <= UTC_TIMESTAMP() AND e.end_at > UTC_TIMESTAMP()
  AND (t.name = 'general' OR (t.name = 'personal' AND e.creator_user_id = p.user_id))
  AND NOT EXISTS (
    SELECT 1 FROM Config c WHERE c.config_key = 'pomodoro.event_id'
    AND CAST(c.config_value AS UNSIGNED) = e.event_id
  );
