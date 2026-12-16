-- seed.sql — reference data only. Safe to re-run (INSERT IGNORE / upserts).
-- No users here: the first admin signs in with Google, then run
--   UPDATE `User` SET role='admin' WHERE email='you@example.com';
-- The general Pomodoro event is added after that (it needs an admin as creator).

INSERT IGNORE INTO `EventType` (`name`, `description`) VALUES
  ('general',  'Admin-run event open to all members'),
  ('personal', 'Member-created event');

INSERT INTO `Season` (`name`, `start_at`, `status`)
SELECT 'Season 1', UTC_TIMESTAMP(), 'active'
WHERE NOT EXISTS (SELECT 1 FROM `Season` WHERE `status` = 'active');

INSERT INTO `Config` (`config_key`, `config_value`, `description`) VALUES
  ('scoring.k',                     '2.5',  'Exponent for partial completion: multiplier = ratio^k'),
  ('streak.min_minutes_per_day',    '15',   'Minutes of work that make a day count toward a streak'),
  ('streak.breakpoints',            '[{"days":3,"multiplier":1.1},{"days":7,"multiplier":1.25},{"days":14,"multiplier":1.5}]', 'Streak length -> score multiplier'),
  ('streak.overtime_saves_per_week','1',    'Missed days forgiven per week (Monday to Sunday, member''s time zone): 0 or 1'),
  ('events.min_exp_to_create',      '0',    'EXP needed to create a personal event (admins exempt); 0 = open to everyone'),
  ('scoring.categories',
   '{"duration":{"short":{"minutes":25,"points":20},"medium":{"minutes":50,"points":50},"long":{"minutes":90,"points":100}},"difficulty":{"easy":{"multiplier":1.0},"normal":{"multiplier":1.1},"hard":{"multiplier":1.25}}}',
   'Presets a creator can pick for a personal event. duration is required, difficulty optional.'),
  ('session.max_planned_minutes',   '240',  'Longest work block a session may plan, in minutes')
ON DUPLICATE KEY UPDATE `config_key` = `config_key`;

-- The shared Pomodoro general event (open-ended). Every timer session belongs to it; members are
-- joined automatically on their first start. A general event needs an admin creator (trg_event_bi),
-- so this block does nothing until an admin exists: promote one, then re-run the seed.
-- Created once; its id is remembered in Config['pomodoro.event_id'].
SET @pomodoro_missing := NOT EXISTS (SELECT 1 FROM `Config` WHERE `config_key` = 'pomodoro.event_id');

INSERT INTO `Event` (`creator_user_id`, `event_type_id`, `title`, `objective`, `status`, `start_at`, `end_at`)
SELECT u.user_id, t.event_type_id, 'Pomodoro',
       'Focus in timed work blocks, with an optional break after each one.', 'active', UTC_TIMESTAMP(), NULL
FROM `User` u
JOIN `EventType` t ON t.name = 'general'
WHERE @pomodoro_missing AND u.role = 'admin'
ORDER BY u.user_id
LIMIT 1;

SET @pomodoro_id := IF(ROW_COUNT() = 1, LAST_INSERT_ID(), NULL);

-- duration_mode 'user_defined': members set their own work length on the timer instead of
-- picking from duration_tiers. Scoring for this mode is decided in the scoring level.
INSERT INTO `GeneralEventConfig` (`event_id`, `event_rules`, `scoring_conf`)
SELECT @pomodoro_id, NULL, JSON_OBJECT('duration_mode', 'user_defined')
FROM DUAL WHERE @pomodoro_id IS NOT NULL;

INSERT INTO `Config` (`config_key`, `config_value`, `description`)
SELECT 'pomodoro.event_id', CAST(@pomodoro_id AS JSON), 'Event that Pomodoro timer sessions belong to'
FROM DUAL WHERE @pomodoro_id IS NOT NULL;
