-- 007_planned_events.sql — personal events become study plans: a goal in hours before a deadline.
-- "Quiz on Monday: 3 hours". Progress is not stored; it is the sum of the event's sessions, so
-- deleting a session or working past the goal is always reflected.

-- NULL for general events and for personal events created before this migration.
ALTER TABLE `Event`
  ADD COLUMN `goal_minutes` SMALLINT UNSIGNED NULL AFTER `objective`,
  ADD CONSTRAINT `chk_event_goal` CHECK (`goal_minutes` IS NULL OR `goal_minutes` > 0);

-- Planning is open to everyone, new members included. Raise the value again to restrict it.
UPDATE `Config` SET `config_value` = '0' WHERE `config_key` = 'events.min_exp_to_create';

-- A personal event no longer picks a duration preset (the timer sets the session length), so
-- 'personal_missing_duration' is gone. The other two rules are unchanged from 003.
CREATE OR REPLACE VIEW `v_event_invariant_violations` AS
SELECT e.event_id, 'general_missing_config' AS problem
FROM `Event` e JOIN `EventType` t ON t.event_type_id = e.event_type_id
WHERE t.name = 'general'
  AND NOT EXISTS (SELECT 1 FROM `GeneralEventConfig` g WHERE g.event_id = e.event_id)
UNION ALL
SELECT e.event_id, 'personal_creator_not_participant'
FROM `Event` e JOIN `EventType` t ON t.event_type_id = e.event_type_id
WHERE t.name = 'personal'
  AND NOT EXISTS (SELECT 1 FROM `EventParticipant` p WHERE p.event_id = e.event_id AND p.user_id = e.creator_user_id);
