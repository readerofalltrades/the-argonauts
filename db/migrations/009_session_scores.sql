-- 009_session_scores.sql — pausing, and scores for whole sessions (Sudip, Scoring & EXP).

-- paused_at: when the current pause began; NULL while running. paused_seconds: pauses already over.
-- run_id: the session_id of rep 1, shared by every rep of the same run, so a run is scored as one.
-- Sessions made before this migration keep run_id NULL and are never scored.
ALTER TABLE `Session`
  ADD COLUMN `run_id`         BIGINT UNSIGNED NULL AFTER `rep_total`,
  ADD COLUMN `paused_at`      DATETIME NULL AFTER `started_at`,
  ADD COLUMN `paused_seconds` INT UNSIGNED NOT NULL DEFAULT 0 AFTER `paused_at`,
  ADD INDEX `idx_session_run` (`run_id`),
  ADD CONSTRAINT `chk_session_pause` CHECK (`paused_at` IS NULL OR `status` = 'active');

-- Deleting a session keeps the score it earned: the record stays, without its session.
-- Still one score per session: a UNIQUE key allows many NULLs.
ALTER TABLE `ScoreRecord` DROP FOREIGN KEY `fk_score_session`;
ALTER TABLE `ScoreRecord`
  MODIFY COLUMN `session_id` BIGINT UNSIGNED NULL,
  ADD CONSTRAINT `fk_score_session` FOREIGN KEY (`session_id`) REFERENCES `Session`(`session_id`) ON DELETE SET NULL;
