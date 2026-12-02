-- 001_init.sql — Alpha tables, FKs, CHECKs, unique constraints.
-- Tables only. Indexes -> 002, views -> 003, triggers -> 004, procedures -> 005.
-- Conventions: UTC DATETIMEs, BIGINT UNSIGNED surrogate keys, no user deletion in Alpha
-- (so FKs to `User` are RESTRICT), history-bearing tables never cascade away.

SET NAMES utf8mb4;

CREATE TABLE `User` (
  `user_id`      BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `google_sub`   VARCHAR(64)  NOT NULL,
  `email`        VARCHAR(255) NOT NULL,
  `display_name` VARCHAR(100) NOT NULL,
  `avatar_url`   VARCHAR(500) NULL,
  `role`         VARCHAR(20)  NOT NULL DEFAULT 'member',
  `exp`          INT UNSIGNED NOT NULL DEFAULT 0,
  `discord_id`   VARCHAR(32)  NULL,
  `created_at`   DATETIME     NOT NULL DEFAULT (UTC_TIMESTAMP()),
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `uq_user_google_sub` (`google_sub`),
  UNIQUE KEY `uq_user_discord_id` (`discord_id`),
  CONSTRAINT `chk_user_role` CHECK (`role` IN ('member','admin'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Kishan's tables (Event, ScoreCategory, GeneralEventConfig, CalendarEntry) are LOCKED; see kishan-schema/DESIGN-LOCK.md.

-- Origin of an event: seeded with 'general' and 'personal'.
CREATE TABLE `EventType` (
  `event_type_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name`          VARCHAR(50)  NOT NULL,
  `description`   VARCHAR(255) NULL,
  PRIMARY KEY (`event_type_id`),
  UNIQUE KEY `uq_eventtype_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `Season` (
  `season_id`   BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name`        VARCHAR(100) NOT NULL,
  `start_at`    DATETIME     NOT NULL,
  `end_at`      DATETIME     NULL,
  `status`      VARCHAR(20)  NOT NULL DEFAULT 'active',
  -- 1 while active, NULL otherwise; UNIQUE allows many NULLs but only one 1.
  `active_flag` TINYINT GENERATED ALWAYS AS (IF(`status` = 'active', 1, NULL)) VIRTUAL,
  PRIMARY KEY (`season_id`),
  UNIQUE KEY `uq_season_one_active` (`active_flag`),
  CONSTRAINT `chk_season_status`  CHECK (`status` IN ('active','closed')),
  CONSTRAINT `chk_season_dates`   CHECK (`end_at` IS NULL OR `end_at` >= `start_at`),
  CONSTRAINT `chk_season_closed_has_end` CHECK (`status` = 'active' OR `end_at` IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `Event` (
  `event_id`        BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `creator_user_id` BIGINT UNSIGNED NOT NULL,
  `event_type_id`   BIGINT UNSIGNED NOT NULL,
  `title`           VARCHAR(150) NOT NULL,
  `objective`       TEXT NULL,
  `status`          VARCHAR(20)  NOT NULL DEFAULT 'draft',
  `start_at`        DATETIME NOT NULL,
  `end_at`          DATETIME NULL,          -- NULL = open-ended (e.g. the Pomodoro general event)
  `archived_at`     DATETIME NULL,          -- soft delete; used once sessions exist
  `created_at`      DATETIME NOT NULL DEFAULT (UTC_TIMESTAMP()),
  `updated_at`      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,  -- server runs in UTC
  PRIMARY KEY (`event_id`),
  CONSTRAINT `fk_event_creator` FOREIGN KEY (`creator_user_id`) REFERENCES `User`(`user_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_event_type`    FOREIGN KEY (`event_type_id`)   REFERENCES `EventType`(`event_type_id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_event_status`   CHECK (`status` IN ('draft','active','closed')),
  CONSTRAINT `chk_event_dates`    CHECK (`end_at` IS NULL OR `end_at` >= `start_at`),
  CONSTRAINT `chk_event_archived` CHECK (`archived_at` IS NULL OR `status` = 'closed')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `ScoreCategory` (
  `score_category_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `event_id`          BIGINT UNSIGNED NOT NULL,
  `category`          VARCHAR(50) NOT NULL,
  `option_key`        VARCHAR(50) NOT NULL,
  PRIMARY KEY (`score_category_id`),
  UNIQUE KEY `uq_scorecategory_event_category` (`event_id`, `category`),
  CONSTRAINT `fk_scorecategory_event` FOREIGN KEY (`event_id`) REFERENCES `Event`(`event_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `GeneralEventConfig` (
  `config_id`    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `event_id`     BIGINT UNSIGNED NOT NULL,
  `event_rules`  JSON NULL,
  `scoring_conf` JSON NOT NULL,
  PRIMARY KEY (`config_id`),
  UNIQUE KEY `uq_generalconfig_event` (`event_id`),
  CONSTRAINT `fk_generalconfig_event` FOREIGN KEY (`event_id`) REFERENCES `Event`(`event_id`) ON DELETE CASCADE,
  CONSTRAINT `chk_generalconfig_json` CHECK (JSON_TYPE(`scoring_conf`) = 'OBJECT'
                                         AND (`event_rules` IS NULL OR JSON_TYPE(`event_rules`) = 'OBJECT'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `EventParticipant` (
  `participant_id`       BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `event_id`             BIGINT UNSIGNED NOT NULL,
  `user_id`              BIGINT UNSIGNED NOT NULL,
  `participation_status` VARCHAR(20) NOT NULL DEFAULT 'joined',
  `joined_at`            DATETIME NOT NULL DEFAULT (UTC_TIMESTAMP()),
  PRIMARY KEY (`participant_id`),
  UNIQUE KEY `uq_participant_event_user` (`event_id`, `user_id`),  -- rejoin = update status
  CONSTRAINT `fk_participant_event` FOREIGN KEY (`event_id`) REFERENCES `Event`(`event_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_participant_user`  FOREIGN KEY (`user_id`)  REFERENCES `User`(`user_id`)  ON DELETE RESTRICT,
  CONSTRAINT `chk_participant_status` CHECK (`participation_status` IN ('joined','left'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `Session` (
  `session_id`       BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`          BIGINT UNSIGNED NOT NULL,
  `event_id`         BIGINT UNSIGNED NOT NULL,
  `status`           VARCHAR(20) NOT NULL DEFAULT 'active',
  `started_at`       DATETIME NOT NULL,
  `ended_at`         DATETIME NULL,
  `planned_seconds`  INT UNSIGNED NOT NULL,
  `completion_ratio` DECIMAL(5,4) NULL,       -- elapsed / planned, capped at 1; NULL while active
  `tag`              VARCHAR(50) NULL,        -- set after the session ends; NULL = untagged
  `active_flag`      TINYINT GENERATED ALWAYS AS (IF(`status` = 'active', 1, NULL)) VIRTUAL,
  PRIMARY KEY (`session_id`),
  UNIQUE KEY `uq_session_one_active_per_user` (`user_id`, `active_flag`),
  CONSTRAINT `fk_session_user`  FOREIGN KEY (`user_id`)  REFERENCES `User`(`user_id`)   ON DELETE RESTRICT,
  CONSTRAINT `fk_session_event` FOREIGN KEY (`event_id`) REFERENCES `Event`(`event_id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_session_status`  CHECK (`status` IN ('active','completed','ended_early')),
  CONSTRAINT `chk_session_planned` CHECK (`planned_seconds` > 0),
  CONSTRAINT `chk_session_ratio`   CHECK (`completion_ratio` IS NULL OR `completion_ratio` BETWEEN 0 AND 1),
  CONSTRAINT `chk_session_end`     CHECK (`ended_at` IS NULL OR `ended_at` >= `started_at`),
  CONSTRAINT `chk_session_state`   CHECK ((`status` = 'active' AND `ended_at` IS NULL)
                                       OR (`status` <> 'active' AND `ended_at` IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `ScoreRecord` (
  `score_record_id`         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`                 BIGINT UNSIGNED NOT NULL,
  `session_id`              BIGINT UNSIGNED NOT NULL,
  `season_id`               BIGINT UNSIGNED NOT NULL,
  `points`                  INT UNSIGNED NOT NULL DEFAULT 0,
  `exp_awarded`             INT UNSIGNED NOT NULL DEFAULT 0,
  `completion_ratio`        DECIMAL(5,4) NOT NULL,
  `counts_for_leaderboard`  TINYINT(1) NOT NULL DEFAULT 1,  -- 1 only for general-event scores
  `awarded_at`              DATETIME NOT NULL DEFAULT (UTC_TIMESTAMP()),
  `revoked_at`              DATETIME NULL,
  `revoked_by`              BIGINT UNSIGNED NULL,
  `revoke_reason`           VARCHAR(255) NULL,
  PRIMARY KEY (`score_record_id`),
  UNIQUE KEY `uq_scorerecord_session` (`session_id`),
  CONSTRAINT `fk_score_user`    FOREIGN KEY (`user_id`)    REFERENCES `User`(`user_id`)       ON DELETE RESTRICT,
  CONSTRAINT `fk_score_session` FOREIGN KEY (`session_id`) REFERENCES `Session`(`session_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_score_season`  FOREIGN KEY (`season_id`)  REFERENCES `Season`(`season_id`)   ON DELETE RESTRICT,
  CONSTRAINT `fk_score_revoker` FOREIGN KEY (`revoked_by`) REFERENCES `User`(`user_id`)       ON DELETE RESTRICT,
  CONSTRAINT `chk_score_ratio`  CHECK (`completion_ratio` BETWEEN 0 AND 1),
  CONSTRAINT `chk_score_revoke` CHECK ((`revoked_at` IS NULL AND `revoked_by` IS NULL)
                                    OR (`revoked_at` IS NOT NULL AND `revoked_by` IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `Streak` (
  `streak_id`             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`               BIGINT UNSIGNED NOT NULL,
  `current_count`         INT UNSIGNED NOT NULL DEFAULT 0,
  `longest_count`         INT UNSIGNED NOT NULL DEFAULT 0,
  `last_qualifying_date`  DATE NULL,        -- Asia/Dhaka calendar date
  `overtime_save_used_at` DATETIME NULL,    -- UTC; ISO week (Dhaka) derived in the service
  PRIMARY KEY (`streak_id`),
  UNIQUE KEY `uq_streak_user` (`user_id`),
  CONSTRAINT `fk_streak_user` FOREIGN KEY (`user_id`) REFERENCES `User`(`user_id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_streak_longest` CHECK (`longest_count` >= `current_count`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `CalendarEntry` (
  `calendar_entry_id`   BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`             BIGINT UNSIGNED NOT NULL,
  `event_id`            BIGINT UNSIGNED NULL,
  `title`               VARCHAR(150) NULL,
  `description`         TEXT NULL,                    -- a personal note; allowed on both kinds
  `start_at`            DATETIME NULL,
  `end_at`              DATETIME NULL,
  `reminder_offset_min` INT UNSIGNED NULL,            -- minutes before start; NULL = no reminder
  PRIMARY KEY (`calendar_entry_id`),
  UNIQUE KEY `uq_calendar_user_event` (`user_id`, `event_id`),   -- an event is added once per user; NULLs may repeat
  CONSTRAINT `fk_calendar_user`  FOREIGN KEY (`user_id`)  REFERENCES `User`(`user_id`)   ON DELETE RESTRICT,
  CONSTRAINT `fk_calendar_event` FOREIGN KEY (`event_id`) REFERENCES `Event`(`event_id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_calendar_shape` CHECK (
        (`event_id` IS NULL     AND `title` IS NOT NULL AND `start_at` IS NOT NULL)
     OR (`event_id` IS NOT NULL AND `title` IS NULL     AND `start_at` IS NULL AND `end_at` IS NULL)),
  CONSTRAINT `chk_calendar_dates`    CHECK (`end_at` IS NULL OR `end_at` >= `start_at`),
  CONSTRAINT `chk_calendar_reminder` CHECK (`reminder_offset_min` IS NULL OR `reminder_offset_min` <= 10080)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `LeaderboardEntry` (
  `leaderboard_entry_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `season_id`   BIGINT UNSIGNED NOT NULL,
  `user_id`     BIGINT UNSIGNED NOT NULL,
  `final_score` INT UNSIGNED NOT NULL,
  `final_rank`  INT UNSIGNED NOT NULL,
  `snapshot_at` DATETIME NOT NULL DEFAULT (UTC_TIMESTAMP()),
  PRIMARY KEY (`leaderboard_entry_id`),
  UNIQUE KEY `uq_leaderboard_season_user` (`season_id`, `user_id`),
  CONSTRAINT `fk_leaderboard_season` FOREIGN KEY (`season_id`) REFERENCES `Season`(`season_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_leaderboard_user`   FOREIGN KEY (`user_id`)   REFERENCES `User`(`user_id`)     ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Recursive M:N on User. One row per unordered pair, ever. Decline and cancel = DELETE the row.
-- If B->A is pending and A sends A->B, the service accepts the existing row instead of inserting.
CREATE TABLE `Friendship` (
  `requester_id` BIGINT UNSIGNED NOT NULL,
  `receiver_id`  BIGINT UNSIGNED NOT NULL,
  `status`       VARCHAR(20) NOT NULL DEFAULT 'pending',
  `requested_at` DATETIME NOT NULL DEFAULT (UTC_TIMESTAMP()),
  `responded_at` DATETIME NULL,
  PRIMARY KEY (`requester_id`, `receiver_id`),
  UNIQUE KEY `uq_friendship_pair` ((LEAST(`requester_id`, `receiver_id`)), (GREATEST(`requester_id`, `receiver_id`))),
  CONSTRAINT `fk_friendship_requester` FOREIGN KEY (`requester_id`) REFERENCES `User`(`user_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_friendship_receiver`  FOREIGN KEY (`receiver_id`)  REFERENCES `User`(`user_id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_friendship_not_self` CHECK (`requester_id` <> `receiver_id`),
  CONSTRAINT `chk_friendship_status`   CHECK (`status` IN ('pending','accepted')),
  CONSTRAINT `chk_friendship_responded` CHECK ((`status` = 'pending' AND `responded_at` IS NULL)
                                            OR (`status` = 'accepted' AND `responded_at` IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- (updated_at is set by the service on change.)
-- Scoring curve (k), streak breakpoints/multipliers, qualifying threshold, event-creation privilege...
CREATE TABLE `Config` (
  `config_key`   VARCHAR(100) NOT NULL,
  `config_value` JSON NOT NULL,
  `description`  VARCHAR(255) NULL,
  `updated_at`   DATETIME NOT NULL DEFAULT (UTC_TIMESTAMP()),
  PRIMARY KEY (`config_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Login sessions for express-mysql-session (set createDatabaseTable:false, tableName:'http_sessions').
CREATE TABLE `http_sessions` (
  `session_id` VARCHAR(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `expires`    INT UNSIGNED NOT NULL,
  `data`       MEDIUMTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL,
  PRIMARY KEY (`session_id`),
  KEY `idx_http_sessions_expires` (`expires`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
