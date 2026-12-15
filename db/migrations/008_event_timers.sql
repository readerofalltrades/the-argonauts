-- 008_event_timers.sql — every planned event has its own timers (Sudip, Session Logging).
-- NULL = the "Just focus" timers, so all timers made before this migration stay there.
-- Deleting an event deletes its timers. Events with sessions are archived instead, and keep them.
ALTER TABLE `TimerPreset`
  ADD COLUMN `event_id` BIGINT UNSIGNED NULL AFTER `user_id`,
  ADD CONSTRAINT `fk_timerpreset_event` FOREIGN KEY (`event_id`) REFERENCES `Event`(`event_id`) ON DELETE CASCADE;
