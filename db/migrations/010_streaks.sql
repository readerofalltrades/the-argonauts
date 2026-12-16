-- 010_streaks.sql — daily streaks in each member's own time zone (Sudip, Streaks).

-- IANA name sent by the browser, e.g. 'America/New_York'. Decides when the member's day starts.
ALTER TABLE `User`
  ADD COLUMN `time_zone` VARCHAR(64) NOT NULL DEFAULT 'Asia/Dhaka' AFTER `exp`;

-- The weekly save now remembers which missed day it covered: a missed Sunday belongs to that
-- week, even though the save is only used on the Monday after it.
ALTER TABLE `Streak`
  CHANGE COLUMN `overtime_save_used_at` `overtime_save_date` DATE NULL;

-- A day counts by minutes worked, not by one session's completion ratio.
DELETE FROM `Config` WHERE `config_key` = 'streak.qualifying_ratio';
INSERT IGNORE INTO `Config` (`config_key`, `config_value`, `description`) VALUES
  ('streak.min_minutes_per_day', '15', 'Minutes of work that make a day count toward a streak');
UPDATE `Config` SET `description` = 'Missed days forgiven per week (Monday to Sunday, member''s time zone): 0 or 1'
WHERE `config_key` = 'streak.overtime_saves_per_week';

-- Same as 003, except local_* now use the member's time zone instead of always Asia/Dhaka.
-- CONVERT_TZ is NULL when MySQL has no time zone tables; the old UTC+6 is used then.
CREATE OR REPLACE VIEW `v_session_facts` AS
SELECT s.session_id, s.user_id, s.event_id, t.name AS event_type, s.status, s.tag,
       s.started_at, s.ended_at, s.planned_seconds, s.completion_ratio,
       CASE WHEN s.completion_ratio IS NULL THEN NULL
            ELSE ROUND(s.completion_ratio * s.planned_seconds) END       AS elapsed_seconds,
       DATE(COALESCE(CONVERT_TZ(s.started_at, '+00:00', u.time_zone), s.started_at + INTERVAL 6 HOUR))    AS local_date,
       HOUR(COALESCE(CONVERT_TZ(s.started_at, '+00:00', u.time_zone), s.started_at + INTERVAL 6 HOUR))    AS local_hour,
       WEEKDAY(COALESCE(CONVERT_TZ(s.started_at, '+00:00', u.time_zone), s.started_at + INTERVAL 6 HOUR)) AS local_weekday,  -- 0 = Monday
       sr.score_record_id, sr.season_id, sr.counts_for_leaderboard,
       (sr.score_record_id IS NOT NULL AND sr.revoked_at IS NULL)        AS has_active_score,
       (sr.revoked_at IS NOT NULL)                                       AS is_revoked,
       CASE WHEN sr.score_record_id IS NOT NULL AND sr.revoked_at IS NULL THEN sr.points      ELSE 0 END AS points,
       CASE WHEN sr.score_record_id IS NOT NULL AND sr.revoked_at IS NULL THEN sr.exp_awarded ELSE 0 END AS exp_awarded
FROM `Session` s
JOIN `User` u       ON u.user_id = s.user_id
JOIN `Event` e      ON e.event_id = s.event_id
JOIN `EventType` t  ON t.event_type_id = e.event_type_id
LEFT JOIN `ScoreRecord` sr ON sr.session_id = s.session_id;
