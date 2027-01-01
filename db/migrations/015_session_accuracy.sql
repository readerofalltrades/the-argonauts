-- 015_session_accuracy.sql — exact logged time, and old rounds no longer count as open (Sudip, Session Logging).
-- Read models only. No stored session, score or streak changes.

-- Same as 010, except elapsed_seconds. It was rebuilt from completion_ratio, which keeps only four
-- decimals, so 60 seconds of 3 hours came back as 59. Now it is end - start - pauses, the same rule
-- as workedSecondsOf() in scoreRules.js. It stays NULL while a session is active (no ended_at).
-- The CAST matters: paused_seconds is UNSIGNED, and MySQL raises an error if such a result goes below 0.
CREATE OR REPLACE VIEW `v_session_facts` AS
SELECT s.session_id, s.user_id, s.event_id, t.name AS event_type, s.status, s.tag,
       s.started_at, s.ended_at, s.planned_seconds, s.completion_ratio,
       GREATEST(0, TIMESTAMPDIFF(SECOND, s.started_at, s.ended_at)
                   - CAST(s.paused_seconds AS SIGNED))                  AS elapsed_seconds,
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

-- Same as 013, plus run_id IS NOT NULL. Rounds from before 009 have no run_id, and NULL = NULL is
-- never true in SQL, so the search for a later round found nothing and they looked open forever.
-- SESSION_COLUMNS in sessionRepository.js applies the same rule to the timer.
CREATE OR REPLACE VIEW v_open_event_runs AS
SELECT s.event_id, s.user_id, s.session_id, s.status, s.paused_at,
       s.started_at, s.planned_seconds, s.paused_seconds
FROM `Session` s
WHERE s.status = 'active' OR (
  s.status = 'completed' AND s.run_id IS NOT NULL AND s.run_ended_at IS NULL
  AND s.rep_number < s.rep_total AND s.preset_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM `Session` n WHERE n.run_id = s.run_id
                  AND n.user_id = s.user_id AND n.rep_number > s.rep_number)
  AND NOT EXISTS (SELECT 1 FROM ScoreRecord r WHERE r.session_id = s.session_id)
);
