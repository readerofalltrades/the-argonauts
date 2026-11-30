-- 002_indexes.sql — query-driven indexes (FK and UNIQUE indexes already exist from 001).

CREATE INDEX `idx_event_type_status_start` ON `Event` (`event_type_id`, `status`, `start_at`);
CREATE INDEX `idx_event_creator`           ON `Event` (`creator_user_id`);
CREATE INDEX `idx_session_user_started`    ON `Session` (`user_id`, `started_at`);
CREATE INDEX `idx_session_event`           ON `Session` (`event_id`);
CREATE INDEX `idx_score_season_user`       ON `ScoreRecord` (`season_id`, `user_id`);   -- leaderboard
CREATE INDEX `idx_score_user_awarded`      ON `ScoreRecord` (`user_id`, `awarded_at`);  -- history/stats
CREATE INDEX `idx_calendar_user_start`     ON `CalendarEntry` (`user_id`, `start_at`);
CREATE INDEX `idx_leaderboard_season_rank` ON `LeaderboardEntry` (`season_id`, `final_rank`);
