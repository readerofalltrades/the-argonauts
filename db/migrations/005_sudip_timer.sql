-- 005_sudip_timer.sql — Pomodoro timer presets and session details (Sudip, Session Logging).

-- Up to 3 timer presets per member (the limit is enforced by the service, which locks the
-- member's User row while counting). A member always has at least one: the server creates
-- "Session" (60 min work, no break) the first time the timer is opened. The upper work limit
-- lives in Config (session.max_planned_minutes) so it can change without a migration.
CREATE TABLE `TimerPreset` (
  `preset_id`     BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  `user_id`       BIGINT UNSIGNED   NOT NULL,
  `name`          VARCHAR(40)       NOT NULL,
  `work_minutes`  SMALLINT UNSIGNED NOT NULL,
  `break_minutes` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  `created_at`    DATETIME NOT NULL DEFAULT (UTC_TIMESTAMP()),
  `updated_at`    DATETIME NOT NULL DEFAULT (UTC_TIMESTAMP()),
  PRIMARY KEY (`preset_id`),
  CONSTRAINT `fk_timerpreset_user` FOREIGN KEY (`user_id`) REFERENCES `User`(`user_id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_timerpreset_name`  CHECK (CHAR_LENGTH(TRIM(`name`)) >= 1),
  CONSTRAINT `chk_timerpreset_work`  CHECK (`work_minutes` >= 1),
  CONSTRAINT `chk_timerpreset_break` CHECK (`break_minutes` <= `work_minutes`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Session details copied from the preset at start, so editing a preset never changes history.
-- preset_id links a session to the timer card it was started from (NULL once that preset is closed).
-- Deleting a session from the timer page is a soft delete: details (preset, name, tag) are wiped and the
-- Journal hides it, while the scoring data (times, planned length, ratio, status, ScoreRecord)
-- stays and still counts for statistics, streaks and EXP.
-- (preset_id is left out of chk_session_deleted: MySQL forbids CHECKs on columns with ON DELETE SET NULL.)
ALTER TABLE `Session`
  ADD COLUMN `preset_id`     BIGINT UNSIGNED   NULL AFTER `event_id`,
  ADD COLUMN `session_name`  VARCHAR(40)       NULL AFTER `preset_id`,
  ADD COLUMN `break_minutes` SMALLINT UNSIGNED NULL AFTER `planned_seconds`,
  ADD COLUMN `deleted_at`    DATETIME          NULL,
  ADD CONSTRAINT `fk_session_preset` FOREIGN KEY (`preset_id`) REFERENCES `TimerPreset`(`preset_id`) ON DELETE SET NULL,
  ADD CONSTRAINT `chk_session_deleted` CHECK (
        `deleted_at` IS NULL
     OR (`status` <> 'active' AND `session_name` IS NULL AND `tag` IS NULL));
