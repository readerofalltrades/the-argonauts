-- 011_manual_breaks.sql — breaks and rounds start only when the member asks (Sudip, Session Logging).
-- break_ends_at, on the round a break follows:
--   NULL                  the round is done and the break has not been started ("Work done")
--   in the future         the break is running until then
--   now or in the past    the break is over or was skipped; the next round waits for the member
-- Rounds that ended before this migration keep NULL, so they show "Work done".
ALTER TABLE `Session`
  ADD COLUMN `break_ends_at` DATETIME NULL AFTER `ended_at`,
  ADD CONSTRAINT `chk_session_break` CHECK (`break_ends_at` IS NULL OR `break_ends_at` >= `ended_at`);
