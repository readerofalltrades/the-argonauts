-- 005_sudip_timer.sql — Pomodoro timer presets (Sudip, Session Logging).
-- Adds to the schema diagram: entity timer_preset, and session.preset_id (FK).
--   user        1 ── has ──     M  timer_preset
--   timer_preset 1 ── starts ── M  session   (optional: preset_id is NULL once the preset is closed)

-- Up to 3 presets per member (the limit is enforced by the service, which locks the member's
-- User row while counting). A member always has at least one: the server creates "Session"
-- (60 min work, no break) the first time the timer is opened. The upper work limit lives in
-- Config (session.max_planned_minutes) so it can change without a migration.
CREATE TABLE `TimerPreset` (
  `preset_id`     BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  `user_id`       BIGINT UNSIGNED   NOT NULL,
  `name`          VARCHAR(40)       NOT NULL,
  `work_minutes`  SMALLINT UNSIGNED NOT NULL,
  `break_minutes` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (`preset_id`),
  CONSTRAINT `fk_timerpreset_user` FOREIGN KEY (`user_id`) REFERENCES `User`(`user_id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_timerpreset_name`  CHECK (CHAR_LENGTH(TRIM(`name`)) >= 1),
  CONSTRAINT `chk_timerpreset_work`  CHECK (`work_minutes` >= 1),
  CONSTRAINT `chk_timerpreset_break` CHECK (`break_minutes` <= `work_minutes`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Which preset a session was started from. The session's own length is still planned_seconds,
-- so editing or closing a preset never changes a past session's ratio.
ALTER TABLE `Session`
  ADD COLUMN `preset_id` BIGINT UNSIGNED NULL AFTER `event_id`,
  ADD CONSTRAINT `fk_session_preset` FOREIGN KEY (`preset_id`) REFERENCES `TimerPreset`(`preset_id`) ON DELETE SET NULL;
