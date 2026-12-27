-- All instants remain UTC. Reuse the same membership rules for reads and linking.
CREATE OR REPLACE VIEW v_calendar_events AS
SELECT p.user_id, e.event_id, e.title, t.name AS event_type,
       CASE WHEN t.name = 'personal' THEN e.end_at ELSE e.start_at END AS start_at,
       e.end_at
FROM EventParticipant p
JOIN `Event` e ON e.event_id = p.event_id
JOIN EventType t ON t.event_type_id = e.event_type_id
WHERE p.participation_status = 'joined'
  AND e.archived_at IS NULL AND e.status <> 'draft' AND e.end_at IS NOT NULL
  AND (t.name = 'general' OR (t.name = 'personal' AND e.creator_user_id = p.user_id))
  AND NOT EXISTS (
    SELECT 1 FROM Config c WHERE c.config_key = 'pomodoro.event_id'
    AND CAST(c.config_value AS UNSIGNED) = e.event_id
  );

CREATE OR REPLACE VIEW v_calendar_items AS
SELECT ce.calendar_entry_id, ce.user_id, 'personal' AS kind, NULL AS event_id,
       ce.title, ce.description, ce.start_at, COALESCE(ce.end_at, ce.start_at) AS end_at,
       ce.reminder_offset_min, ce.start_at - INTERVAL ce.reminder_offset_min MINUTE AS reminder_at
FROM CalendarEntry ce
WHERE ce.event_id IS NULL
UNION ALL
SELECT ce.calendar_entry_id, ce.user_id,
       CASE WHEN e.event_type = 'personal' THEN 'deadline' ELSE 'event' END, e.event_id,
       e.title, ce.description, e.start_at, e.end_at, ce.reminder_offset_min,
       e.start_at - INTERVAL ce.reminder_offset_min MINUTE
FROM CalendarEntry ce
JOIN v_calendar_events e ON e.user_id = ce.user_id AND e.event_id = ce.event_id;
