-- 006_session_reps.sql — repeated work rounds for timers (Sudip, Session Logging).
-- A timer can repeat its work + break block: 25 min work + 5 min break x 3 reps = 1 h 30 min.
-- Every work round is its own Session row, so finished rounds count even if the member stops.

-- How many rounds the timer runs. 1 = a single block, as before.
ALTER TABLE `TimerPreset`
  ADD COLUMN `reps` TINYINT UNSIGNED NOT NULL DEFAULT 1 AFTER `break_minutes`,
  ADD CONSTRAINT `chk_timerpreset_reps` CHECK (`reps` BETWEEN 1 AND 10);

-- rep_number / rep_total: "round 2 of 3", fixed when the round starts so later edits to the
-- timer never change it. run_ended_at: when the member skipped the last break or stopped the
-- remaining rounds; NULL if the run simply ran its course.
ALTER TABLE `Session`
  ADD COLUMN `rep_number`   TINYINT UNSIGNED NOT NULL DEFAULT 1 AFTER `preset_id`,
  ADD COLUMN `rep_total`    TINYINT UNSIGNED NOT NULL DEFAULT 1 AFTER `rep_number`,
  ADD COLUMN `run_ended_at` DATETIME NULL AFTER `ended_at`,
  ADD CONSTRAINT `chk_session_rep` CHECK (`rep_number` BETWEEN 1 AND `rep_total`);
