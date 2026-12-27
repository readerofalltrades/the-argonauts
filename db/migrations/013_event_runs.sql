-- Preserve the schedule lock and archive policy even after journal deletion.
ALTER TABLE `Event` ADD COLUMN had_deleted_work BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TRIGGER trg_session_history_bd BEFORE DELETE ON `Session` FOR EACH ROW
  UPDATE `Event` SET had_deleted_work = TRUE, updated_at = updated_at
  WHERE event_id = OLD.event_id AND had_deleted_work = FALSE;

-- Only the tail of an interrupted run can be waiting for another round.
CREATE OR REPLACE VIEW v_open_event_runs AS
SELECT s.event_id, s.user_id, s.session_id, s.status, s.paused_at,
       s.started_at, s.planned_seconds, s.paused_seconds
FROM `Session` s
WHERE s.status = 'active' OR (
  s.status = 'completed' AND s.run_ended_at IS NULL
  AND s.rep_number < s.rep_total AND s.preset_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM `Session` n WHERE n.run_id = s.run_id
                  AND n.user_id = s.user_id AND n.rep_number > s.rep_number)
  AND NOT EXISTS (SELECT 1 FROM ScoreRecord r WHERE r.session_id = s.session_id)
);
