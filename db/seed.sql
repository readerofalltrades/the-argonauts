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
  ('streak.qualifying_ratio',       '0.8',  'Min completion ratio for a session to count toward a streak'),
  ('streak.breakpoints',            '[{"days":3,"multiplier":1.1},{"days":7,"multiplier":1.25},{"days":14,"multiplier":1.5}]', 'Streak length -> score multiplier'),
  ('streak.overtime_saves_per_week','1',    'Overtime saves allowed per ISO week (Asia/Dhaka)'),
  ('events.min_exp_to_create',      '50',   'EXP needed to create a personal event (admins exempt)'),
  ('scoring.categories',
   '{"duration":{"short":{"minutes":25,"points":20},"medium":{"minutes":50,"points":50},"long":{"minutes":90,"points":100}},"difficulty":{"easy":{"multiplier":1.0},"normal":{"multiplier":1.1},"hard":{"multiplier":1.25}}}',
   'Presets a creator can pick for a personal event. duration is required, difficulty optional.')
ON DUPLICATE KEY UPDATE `config_key` = `config_key`;
