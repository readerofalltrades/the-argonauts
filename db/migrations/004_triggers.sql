-- 004_triggers.sql — triggers.
-- DRAFT: contains only Kishan's triggers (events, score categories, config, personal-event privacy).
-- Sudip's and Nabil's triggers (EXP sync, streak, season snapshot...) get appended when their schemas are locked.
-- The service layer validates first; these make the database refuse bad rows even if the app has a bug.
-- Runs through the migration runner (multipleStatements; DELIMITER is a client-only feature and is not needed).
-- REQUIRES the MySQL container to run with --skip-log-bin (see docker-compose.yml). With binary logging on, the
-- non-SUPER app user gets ER_BINLOG_CREATE_ROUTINE_NEED_SUPER (1419) on CREATE TRIGGER.

CREATE TRIGGER `trg_event_bi` BEFORE INSERT ON `Event` FOR EACH ROW
BEGIN
  DECLARE v_type VARCHAR(50);
  DECLARE v_role VARCHAR(20);
  SELECT name INTO v_type FROM `EventType` WHERE event_type_id = NEW.event_type_id;
  SELECT role INTO v_role FROM `User` WHERE user_id = NEW.creator_user_id;
  IF v_type = 'general' AND v_role <> 'admin' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'General events can only be created by an admin';
  END IF;
  IF v_type = 'personal' AND NEW.end_at IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Personal events need an end time';
  END IF;
END;

CREATE TRIGGER `trg_event_bu` BEFORE UPDATE ON `Event` FOR EACH ROW
BEGIN
  DECLARE v_type VARCHAR(50);
  IF NEW.event_type_id <> OLD.event_type_id OR NEW.creator_user_id <> OLD.creator_user_id THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Event type and creator cannot change';
  END IF;
  SELECT name INTO v_type FROM `EventType` WHERE event_type_id = NEW.event_type_id;
  IF v_type = 'personal' AND NEW.end_at IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Personal events need an end time';
  END IF;
END;

CREATE TRIGGER `trg_generalconfig_bi` BEFORE INSERT ON `GeneralEventConfig` FOR EACH ROW
BEGIN
  DECLARE v_type VARCHAR(50);
  SELECT t.name INTO v_type FROM `Event` e JOIN `EventType` t ON t.event_type_id = e.event_type_id
   WHERE e.event_id = NEW.event_id;
  IF v_type <> 'general' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only general events have a config';
  END IF;
END;

-- Score categories: personal events only, and the chosen preset must exist in Config 'scoring.categories'.
CREATE TRIGGER `trg_scorecategory_bi` BEFORE INSERT ON `ScoreCategory` FOR EACH ROW
BEGIN
  DECLARE v_type VARCHAR(50);
  DECLARE v_ok INT;
  SELECT t.name INTO v_type FROM `Event` e JOIN `EventType` t ON t.event_type_id = e.event_type_id
   WHERE e.event_id = NEW.event_id;
  IF v_type <> 'personal' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Score categories belong to personal events only';
  END IF;
  SELECT COUNT(*) INTO v_ok FROM `Config`
   WHERE config_key = 'scoring.categories'
     AND JSON_CONTAINS_PATH(config_value, 'one', CONCAT('$."', NEW.category, '"."', NEW.option_key, '"'));
  IF v_ok = 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Unknown score category preset';
  END IF;
END;

CREATE TRIGGER `trg_scorecategory_bu` BEFORE UPDATE ON `ScoreCategory` FOR EACH ROW
BEGIN
  DECLARE v_ok INT;
  SELECT COUNT(*) INTO v_ok FROM `Config`
   WHERE config_key = 'scoring.categories'
     AND JSON_CONTAINS_PATH(config_value, 'one', CONCAT('$."', NEW.category, '"."', NEW.option_key, '"'));
  IF v_ok = 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Unknown score category preset';
  END IF;
END;

-- Touches Sudip's table (EventParticipant) because it enforces MY visibility rule:
-- a personal event can only ever have its creator as a participant.
CREATE TRIGGER `trg_participant_bi` BEFORE INSERT ON `EventParticipant` FOR EACH ROW
BEGIN
  DECLARE v_type VARCHAR(50);
  DECLARE v_creator BIGINT UNSIGNED;
  SELECT t.name, e.creator_user_id INTO v_type, v_creator
    FROM `Event` e JOIN `EventType` t ON t.event_type_id = e.event_type_id
   WHERE e.event_id = NEW.event_id;
  IF v_type = 'personal' AND v_creator <> NEW.user_id THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Personal events are private to their creator';
  END IF;
END;
