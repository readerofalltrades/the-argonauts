# The Argonauts development log

CSE370 · Alpha 0.0

This timeline starts with the project’s recorded initialization on 30 October 2026 and ends at the latest development milestone in the supplied records.

## Project kickoff

1. **Initialized The Argonauts on 30 October 2026.** The project set out to help users turn logged activity into consistent progress and to deliver a working CSE370 lab project. _The Alpha centered on a personal workflow the team could build and demonstrate._

2. **Agreed on the nine-feature Alpha scope.** The team kept personal activity tracking and limited Friends functionality in Alpha and deferred guilds, collaborative events, and badges to Beta. _The scope kept the initial build focused on logging work, seeing progress, and comparing seasonal results._

3. **Assigned three features to each contributor.** Kishan took Events, Calendar, and Personal Statistics. Sudip took Session Logging, Streaks, and Scoring & EXP. Nabil took Activity Journal, Global Seasonal Leaderboard, and Friends. The team shared schema review, integration, testing, and documentation. _Each feature had an owner while the team shared responsibility for how they fit together._

## Phase 1: Design review

4. **Reviewed the draft ER diagram.** Found missing entities (Badge/UserBadge), `activity_log` that should be `CalendarEntry`, missing `User` columns (`google_sub`, `avatar_url`, `discord_id`), typos, and inconsistent naming. _Why: cheaper to fix on paper than in SQL._
5. **Explained how to build the relational schema.** Map entities to tables by hand, normalize, write DDL, then verify visually (draw.io, MySQL Workbench, Adminer). _Why: no ORM is allowed, so hand-written SQL migrations are the source of truth._
6. **Outlined what `001_init.sql` will contain.** 14–15 tables in dependency order, with PKs, FKs, `ON DELETE` choices, CHECK and UNIQUE constraints. Indexes, views, triggers and procedures go in later files. _Why: keeps each migration small and ordered._

## Phase 2: Repo and tooling

7. **Fixed the first push.** `README.md` was never staged, so no commit existed and `main` didn't exist. Ran `git add`, `commit`, `push`. _Why: git only commits staged files._
8. **Switched the remote from HTTPS to SSH.** `git remote set-url origin git@github.com:...`. _Why: HTTPS prompts for a password even when an SSH key is set up._
9. **Created the folder structure.** `client`, `server`, `shared`, `db/migrations`, `e2e`. _Why: matches the layout in the project doc._
10. **Created the root `package.json`.** It uses npm workspaces and shortcut scripts. _Why: one `npm install` for all packages, and shared commands from the root._
11. **Created `.gitignore`.** _Why: keep `node_modules`, `.env` and build output out of git._
12. **Created `.env.example` and a local `.env`.** _Why: the template tells teammates which variables exist, while the real file (ignored) keeps secrets off GitHub._
13. **Adapted commands to fish.** Fish has no heredocs, so files were made with `printf` or an editor. _Why: bash-style commands failed in the terminal._
14. **Agreed on Conventional Commits.** `type(scope): description`. _Why: a readable history and an easy source for documentation later._

## Phase 3: Database

15. **Wrote `docker-compose.yml`.** MySQL 8.4 (utf8mb4, UTC) plus Adminer, with a persistent volume. _Why: everyone gets an identical database with no local MySQL install._
16. **Installed the Docker Compose plugin.** `docker compose` was an unknown command. _Why: the plugin is packaged separately on many Linux distros._
17. **Started the containers and logged in to Adminer.** _Why: to confirm the database works before writing code against it._

## Phase 4: Server foundation

18. **Created `server/` with its own `package.json`, and installed Express, mysql2 and dotenv.** _Why: Express is the API, mysql2 is the raw-SQL driver, and dotenv loads `.env`._
19. **Wrote `config/env.js`.** It loads the root `.env` and exports one `env` object. _Why: all configuration lives in one place._
20. **Wrote `db/pool.js`.** A connection pool with `timezone: 'Z'`. _Why: connections are reused, and all timestamps are UTC._
21. **Wrote `app.js`, `server.js` and a `/api/v1/health` route.** _Why: proves the server can reach MySQL, and the app/server split lets Supertest import the app later._
22. **Wrote `withTransaction.js`.** _Why: score records, EXP and season resets must all succeed or all roll back._
23. **Wrote `db/run-migrations.js`.** It records applied files in a `schema_migrations` table and skips them next time. _Why: numbered migrations run once, in order, and are safe to re-run._
24. **Fixed `ECONNREFUSED` on the migration run.** The MySQL container wasn't running, so `docker compose up -d` solved it. _Why: nothing was listening on port 3306._

## Phase 5: Team onboarding

25. **Wrote a setup guide for Linux/fish users, then a macOS version.** Prerequisites, clone, install, env, Docker, Adminer, API check, workflow and troubleshooting. _Why: teammates should reproduce the environment in minutes. It can go into `README.md`._
26. **Wrote setup guides for Windows and CachyOS, and aligned all three with the real repo.** Scripts renamed to `db:migrate`, `db:seed`, `dev:server`, `dev:client`. API port corrected to 4000. Adminer login corrected to server `db`. Startup changed to `docker compose up -d --wait`. _Why: guides that name the wrong script or port fail on the first step for a teammate._

## Phase 6: Schema design decisions

27. **Reviewed the proposal and the dev doc against each other.** The two documents agree on features, owners, entities and rules. The draft SQL did not: missing `User` columns, cascades that would destroy score history, missing UNIQUE constraints, no planned duration on `Session`, and several rules left undefined. _Why: cheaper to fix on paper than after three people code against the tables._
    
28. **Settled ten design decisions.**
    
    - Personal-event scores do not count toward the global leaderboard (they still earn EXP).
    - Every session belongs to an event, so `Session.event_id` and `ScoreRecord.session_id` are NOT NULL.
    - Completion ratio is elapsed ÷ planned, capped at 1, so `Session.planned_seconds` is required.
    - The tag lives on `Session`, set after the session ends.
    - `EventType` means origin: `general` or `personal`.
    - Events that have started are soft-deleted (`archived_at`). Events that have not started can be hard-deleted.
    - A streak qualifies on a completed session at or above a configurable ratio. The overtime-save week is the ISO week in Asia/Dhaka.
    - If B→A is pending and A sends A→B, the request is accepted automatically.
    - Scoring and streak settings live in a `Config` table, with per-event overrides only in `GeneralEventConfig`.
    
    _Why: each of these changes table structure, so they had to be fixed before writing SQL._
    
29. **Resolved a conflict between two decisions.** An explicit `Event.scope` column duplicated "event type is general or personal", so `scope` was dropped and `EventType` carries the origin. Pomodoro is a general event identified by its `GeneralEventConfig`. _Why: one source of truth for what kind of event it is._
    
30. **Made further decisions while drafting.**
    
    - Declining or cancelling a friend request deletes the row, so friendship status is only `pending` or `accepted`.
    - A session that has a score cannot be deleted. Admins revoke the score and the session stays.
    - There is no user deletion in Alpha, so every foreign key to `User` is `RESTRICT`.
    - Calendar entries linked to a hard-deleted event are deleted with it.
    - `Event.tag` was dropped.
    - Login sessions live in their own `http_sessions` table.
    
    _Why: history-bearing tables must never cascade away, and the names must not clash with the work-session table._
    

## Phase 7: Schema files

31. **Wrote `001_init.sql`.** 15 tables: `User`, `EventType`, `Season`, `Event`, `ScoreCategory`, `GeneralEventConfig`, `EventParticipant`, `Session`, `ScoreRecord`, `Streak`, `CalendarEntry`, `LeaderboardEntry`, `Friendship`, `Config`, `http_sessions`. It uses `BIGINT UNSIGNED` keys, UTC `DATETIME`, CHECKs on status columns, and `RESTRICT` where history matters. Rules enforced in the schema itself:
    
    - one active season at a time, and one active session per user (generated-column unique keys)
    - one participation row per user per event
    - one score per session, and one leaderboard row per user per season
    - one friendship row per unordered pair of users, and no self-friending
    - ratio between 0 and 1, and consistent revoke fields
    
    _Why: constraints in the database protect the data however the app code behaves._
    
32. **Wrote `002_indexes.sql`.** Indexes for the leaderboard, history, calendar and event listing queries. _Why: foreign keys and UNIQUE constraints already index themselves, so only query-driven indexes are added._
    
33. **Wrote `seed.sql`.** Reference data only: event types `general` and `personal`, one active season, and five `Config` rows (scoring exponent, streak qualifying ratio, streak breakpoints, overtime saves per week, event-creation EXP threshold). It is safe to re-run. It creates no users, because the first admin signs in with Google and is promoted by hand. _Why: a known starting state after every reset._
    
34. **Validated the files on MySQL 8.0 before sharing.** All tables build cleanly and the seed runs twice without duplicating rows. Attempts to break the rules were rejected: self-friend, reverse-direction duplicate friend, second active season, second active session, ratio above 1, second score per session, half-filled revoke, and deleting a scored session. Hard-deleting an unstarted event removed its participants and calendar entries. _Why: the Friendship functional index and the CHECKs on foreign-key columns are version-sensitive, so they were tested rather than assumed._
    

## Phase 8: Applying the schema

35. **Hit a port conflict on 8080.** Steam's web helper was using the port, so Adminer would not start and the `db` container was cancelled with it. Stopped Steam. The planned fix is `"${ADMINER_PORT:-8080}:8080"` with a local override in `.env`. _Why: each person can resolve a local conflict without changing the shared file._
36. **Found the scripts in the wrong place.** `db:migrate` and `db:seed` were in `server/package.json`, where their paths resolve inside `server/`. They belong in the root `package.json`, with `db:seed` added there. _Why: workspace scripts run from the workspace folder._
37. **Moved `seed.sql` out of `db/migrations/`.** A migration runner executes every `.sql` file in its folder, so the seed would have been applied and recorded as a migration. It now lives at `db/seed.sql`. _Why: structure and data are separate steps._
38. **Fixed `PROTOCOL_CONNECTION_LOST` on the first migrate.** On a fresh volume MySQL starts, shuts down and starts again, and the runner connected during the restart. Fixed with `docker compose up -d --wait` (the healthcheck was already in place) and a connection retry in `run-migrations.js`. _Why: `up -d` returns before the database is ready._
39. **Verified the result in Adminer.** 16 tables (the 15 from `001` plus `schema_migrations`). `EventType` has about 2 rows, `Season` about 1, `Config` about 5, and `schema_migrations` about 2. _Why: confirms the migrations and seed ran from nothing._
40. **Reviewed the repo code.** Confirmed `multipleStatements: true` is already set, the API port is 4000, and `client/` and `shared/` are listed as workspaces but do not exist yet. _Why: to make the guides and the next steps match what is actually in the repo._

## Phase 9: Google Cloud setup

41. **Created the Google OAuth client.** New Google Cloud project, consent screen set to External, and a "Web application" client with authorized JavaScript origins `http://localhost:5173` and `http://localhost`. No redirect URIs. Teammates added as test users. _Why: sign-in uses the Google Identity Services ID-token flow, where the browser gets a signed token and the server verifies it. That needs only the public Client ID._
42. **Confirmed the client secret is not needed.** It is only used by the redirect-based authorization code flow, so it stays out of `.env`, the docs and git. _Why: nothing in the Alpha plan calls Google APIs on a user's behalf._
43. **Put `GOOGLE_CLIENT_ID` in the root `.env`.** _Why: the server checks every token's audience against it._

## Phase 10: Auth dependencies and config

44. **Installed `google-auth-library`, `express-session` and `express-mysql-session` in `server`.** _Why: token verification, the session middleware, and a session store that writes to the `http_sessions` table from `001_init.sql`._
45. **Cleared the `npm audit` warnings without `--force`.** `express-mysql-session` carried its own nested `mysql2@3.10.2`, flagged as vulnerable. Added `"overrides": { "mysql2": "^3.24.6" }` to the root `package.json`, deleted `node_modules` and `package-lock.json`, and reinstalled. `npm ls mysql2` now shows one version. _Why: `npm audit fix --force` would have downgraded `express-mysql-session` to an older major version. The first nested override and a plain `npm install` did nothing because the old copy was still locked._
46. **Generated a real `SESSION_SECRET`.** `crypto.randomBytes(32)` as hex, each developer makes their own. _Why: the placeholder `change-me` must never sign real cookies._
47. **Extended `config/env.js`.** Added `nodeEnv`, `sessionSecret` and `googleClientId`, plus a `required()` helper that throws `Missing required env var: <name>` at startup. _Why: a missing value should stop the server immediately instead of failing later with a confusing auth error._

## Phase 11: Sessions

48. **Wrote `middleware/session.js`.** `express-session` with an `express-mysql-session` store that reuses the existing pool, `createDatabaseTable: false`, table `http_sessions`, 7-day expiry and expired-row cleanup. The cookie is `argo.sid`, httpOnly, `SameSite=Lax`, and `secure` in production. `saveUninitialized: false`. _Why: the schema already owns the table, and anonymous visitors should not create rows._
49. **Fixed `Error: secret option required for sessions`.** The new `env.js` had not been saved yet, so `env.sessionSecret` was `undefined`. _Why: with the `required()` helper in place, this now fails at startup with a clear message._
50. **Fixed `ECONNREFUSED ::1:3306`.** The MySQL container was not running. `docker compose up -d --wait` brought it back, and the `dbdata` volume kept the tables. _Why: nothing was listening on port 3306, the same cause as item 24._
51. **Fixed `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED`.** Added `allowPublicKeyRetrieval: process.env.NODE_ENV !== 'production'` to the `db` block in `env.js`. Both the pool and the migration runner spread `env.db`, so one line covers both. _Why: MySQL 8.4 uses `caching_sha2_password`, and the newer `mysql2` refuses to fetch the RSA key over a non-TLS connection unless told to. That is acceptable for a local Docker database and is off in production._

## Phase 12: Google login on the server

52. **Wrote `repositories/userRepository.js`.** `findByGoogleSub`, `findById` and `upsertFromGoogle`. The upsert is a single `INSERT ... ON DUPLICATE KEY UPDATE` that refreshes email, display name and avatar but never `role` or `exp`. _Why: two simultaneous first logins cannot both insert, and a manual admin promotion survives re-login._
53. **Wrote `services/authService.js`.** It verifies the ID token with `google-auth-library` using `audience: GOOGLE_CLIENT_ID`, requires a verified email, throws `InvalidTokenError` on failure, then upserts and returns the user. Users are matched on `google_sub`, not email. _Why: the audience check rejects tokens minted for another app, and `sub` never changes while email can._
54. **Wrote `controllers/authController.js` (`googleLogin`).** Zod validates the body (`credential`), returns 400 for a bad request and 401 for a bad token, and regenerates the session id before storing `userId`. _Why: regenerating on login prevents session fixation, and Express 5 forwards any other rejected promise to the error handler._
55. **Wrote `routes/authRoutes.js` and mounted it at `/api/v1/auth`.** Tested with `curl`: an empty body returns 400 `invalid_request`, a fake token returns 401 `invalid_token`, and neither creates a row in `http_sessions`. _Why: a real token needs the browser, but the failure paths can be proven now._
56. **Wrote `middleware/auth.js`.** `requireAuth` reloads the user from the database on every request and destroys sessions that point at a missing user. `requireRole(...roles)` returns 403 for the wrong role. _Why: a role change takes effect on the next request with no re-login._
57. **Added `me` and `logout` handlers.** `GET /auth/me` (guarded, `Cache-Control: no-store`) and `POST /auth/logout` (destroys the session, clears the cookie, returns 204, safe to call twice). Verified with `curl`: `/me` returns 401 and `/logout` returns 204 with the cookie cleared. _Why: the client needs a way to ask who is signed in and to sign out._

## Phase 13: Client scaffold

58. **Created `client/` with the Vite React template and Tailwind v4.** Replaced `vite.config.js` with the React and Tailwind plugins, the `@` alias, port 5173 with `strictPort`, and a dev proxy sending `/api` to `http://localhost:4000`. Added `jsconfig.json` and removed the template leftovers. _Why: the proxy makes the browser and the API same-origin, so the session cookie works with no CORS setup, and `strictPort` keeps the origin matching Google Cloud._
59. **Fixed `Cannot find package '@tailwindcss/vite'`.** The Tailwind install had not run. `npm install tailwindcss @tailwindcss/vite -w client` fixed it. _Why: the config imported a package that was never installed._
60. **Ran the API and client in two terminals.** `npm run dev:server` stays in the foreground, so a second command in the same terminal never started. _Why: each dev process needs its own terminal._
61. **Confirmed ESLint in `client/`.** The Vite template already ships it with the react-hooks and react-refresh plugins, and `npm run lint -w client` is clean. Server ESLint and Prettier are still not set up. _Why: the project doc asks for `eslint-plugin-react-hooks`, which the template covers._

## Phase 14: Client auth and Google button

62. **Built the client auth plumbing.** `lib/api.js` (a `fetch` wrapper with `ApiError`), `lib/queryClient.js`, `auth/authContext.js`, `auth/AuthProvider.jsx` (asks `/auth/me` on load via TanStack Query, and a 401 means "logged out", not an error), `auth/ProtectedRoute.jsx`, plus `LoginPage`, `HomePage`, `App.jsx` routes and `main.jsx`. _Why: every page can ask `useAuth()` who is signed in, and private routes redirect to `/login`._
63. **Verified the skeleton before adding the button.** `/` redirected to `/login`, `GET /auth/me` returned 401 in the Network tab (the expected result), and lint was clean. _Why: prove the routing and the 401 handling before adding Google to the mix._
64. **Added the Google Sign-In button.** Installed `@react-oauth/google`, added `VITE_GOOGLE_CLIENT_ID` to `.env` and `.env.example`, set `envDir` in `vite.config.js` to read the repo-root `.env`, wrapped the app in `GoogleOAuthProvider`, and added `GoogleLogin` to `LoginPage`. _Why: Vite only exposes `VITE_` variables to the browser, so `SESSION_SECRET` stays server-side. The client ID is public._
65. **Tested the full login flow.** Sign-in with a test-user account landed on the Welcome page. A refresh stayed signed in, `GET /auth/me` returned 200, the `User` and `http_sessions` tables each gained a row, and signing out removed the session row. _Why: confirms token verification, the upsert, the session store and the cookie all work together._
66. **Promoted the first admin by hand.** `UPDATE \`User` SET role = 'admin' WHERE email = '...'`in Adminer. The Home page showed`admin`after a refresh with no re-login. _Why: matches the design that the first admin is set through the`role`column, and proves`requireAuth` reads the role fresh._

## Phase 15: Git and merge

67. **Checked local files before committing.** Confirmed that Git ignores `.env` and `node_modules` and that `.env.example` contains placeholders. _Why: this keeps the local session secret out of version control._
68. **Committed in three Conventional Commits and pushed.** `docs:` for the setup guides, `feat(auth):` for the server auth, `feat(client):` for the scaffold with the lockfile. _Why: a readable history that doubles as a source for documentation._
69. **Merged `feature/schema-001` into `main` through pull request #1.** Merge commit `16dc85c`, 39 files changed, no `.env` or `node_modules` in the diff. Local `main` pulled and verified. _Why: a pull request leaves a record and shows exactly what lands on `main`._

70. Deleted the merged branch locally and on GitHub.
## Phase 16: Design review of the events, calendar and statistics tables

71. **Reviewed the project doc against the repo.** The entity tables no longer matched `001_init.sql` (`Event.tag`, `ScoreRecord.event_id` and the old calendar columns were still listed, and the early draft SQL was still in the doc). "Event results award score" cannot work, because `ScoreRecord.session_id` is `NOT NULL`, so every score comes from a session. Stuck `active` sessions, which block the one-active-session-per-user key, were noted for the session owner. _Why: lock one feature group's tables first, so the other two owners can build on stable ground._
    
72. **Listed 18 issues in the Events, Calendar and Statistics tables and ranked them.** The structural ones were: creators could author their own scoring rules, cross-table rules that a CHECK cannot express, no agreed contract with the other owners, calendar entries that copied event data, a `CASCADE` foreign key that blocks a CHECK, fuzzy delete versus archive rules, and undefined visibility for personal events. The rest were smaller (EXP threshold, shared stats query, edit rules, status values, JSON validation, open-ended events, privacy, reminders, doc drift, housekeeping, performance). _Why: the issues that change table structure had to be settled before any DDL was written._
    
73. **Chose the recommended fix for each structural issue.**
    
    - Creators pick presets (`duration`, optional `difficulty`). The point values live in `Config` and only admins edit them.
    - Cross-table rules are enforced in the create/update transaction, backed by triggers, and checked by a view that must always be empty.
    - Linked calendar entries store only `(user_id, event_id)`. Title and times are read live from `Event`, and reminders are minute offsets.
    - `CalendarEntry.event_id` becomes `RESTRICT`, and hard-deleting an event deletes its linked entries first, in the same transaction.
    - An event is hard-deleted only if it has no sessions. Otherwise it is archived.
    - Personal events are private to their creator, who is auto-joined.
    - The creation threshold drops to 50 EXP, and admins are exempt.
    
    _Why: each choice removes an exploit, a stale copy, or a rule the database could not otherwise protect._
    
74. **Made further decisions on edit rules, status and statistics.**
    
    - Scoring changes affect future sessions only, because `ScoreRecord` stores the points at award time.
    - After a personal event starts, only the title and objective stay editable.
    - Status stays a control field (`draft`, `active`, `closed`). The phase (upcoming, ongoing, ended, archived) is derived at read time, and cancelling an event means archiving it.
    - Open-ended events cannot be added to the calendar.
    - Statistics are live queries over one shared view, with the Dhaka day taken as `started_at + 6 hours`. Stats endpoints take no user id.
    - Reminders are in-app only.
    
    _Why: a few rules each needed one answer, so the other owners do not have to guess._
    

## Phase 17: Rewriting the tables and adding views and triggers

75. **Rewrote four tables in `001_init.sql`.** `Event` gains `updated_at` and a CHECK that archived rows are closed. `ScoreCategory` becomes `(category, option_key)` with a unique key per event and category. `GeneralEventConfig` gains a CHECK that both JSON columns are objects. `CalendarEntry` gets a nullable title and times, `reminder_offset_min`, and a CHECK that a row is either a personal entry or a linked entry. The other eleven tables are unchanged. _Why: the files were not frozen yet, so editing in place was cheaper than a corrective migration._
    
76. **Updated `002_indexes.sql` and `seed.sql`.** Dropped `idx_event_creator` and `idx_session_event`, because MySQL had already created an index for each of those foreign keys. The seed now has six `Config` rows: the `scoring.categories` presets are added and `events.min_exp_to_create` goes from 100 to 50. It is still safe to re-run. _Why: item 32 said only query-driven indexes are added, and these two were not._
    
77. **Wrote `003_views.sql` with four views.** `v_event_list` (derived phase and participant count), `v_calendar_items` (personal and linked entries in one shape, with the reminder time computed), `v_session_facts` (one row per session, revoked scores counted as zero, Dhaka date, hour and weekday), and `v_event_invariant_violations`. _Why: the calendar, the statistics and the other owners' features each need one shared query, so their numbers cannot disagree._
    
78. **Wrote `004_triggers.sql` with six triggers.** Only admins create general events. Personal events need an end time. Event type and creator never change. A config row belongs only to a general event. A score category belongs only to a personal event, and only from an existing preset. Only the creator can join a personal event. The last one sits on `EventParticipant`, which belongs to the session owner, because it enforces the visibility rule. _Why: the service validates first, but the database should refuse bad rows even when the app has a bug._
    
79. **Wrote the design lock document.** Rules, JSON shapes, the contract for the session and leaderboard work (session options as `{minutes, points}`, when a session may start, which scores count for the leaderboard), four open questions for the session owner, and replacement entity-table rows. _Why: the other two can build against one page instead of guessing from the SQL._
    

## Phase 18: Validating and applying

80. **Validated the files on MySQL 8.0 before applying them.** About 20 attempts to break the rules were rejected: a member creating a general event, a personal event with no end time, an invented score preset, a category on a general event, a config on a personal event, another user joining a personal event, a non-object scoring config, changing an event's type, an archived row that was still active, three malformed calendar rows, a calendar event linked twice, deleting an event that still had a linked entry, and deleting an event that had a session. The valid cases passed, including a personal event with categories and a creator row, and the transaction delete (entries first, then the event). _Why: the CHECKs on foreign-key columns and the JSON path in the preset trigger are version-sensitive, so they were tested rather than assumed._
    
81. **Tested the views with sample data.** A session started at 18:30 UTC lands on the next Dhaka day. Revoking a score zeroes its points and EXP in `v_session_facts`. A linked calendar entry follows a rescheduled event, including its reminder time, and disappears when the user leaves or the event is archived. The violations view caught all three deliberately broken events. _Why: the views are what the pages will read, so they were checked with real rows._
    
82. **Hit the 8080 port conflict again on the first reset.** The `db` container started, but Adminer did not. Closed the program using the port, and the compose file did not change. The `ADMINER_PORT` override planned in item 35 is still not in the file. _Why: the conflict is local to one machine, but the shared file is still the one place to fix it for everyone._
    
83. **Fixed `ER_BINLOG_CREATE_ROUTINE_NEED_SUPER` (1419) on `004_triggers.sql`.** Migrations `001` to `003` applied, then `CREATE TRIGGER` failed. Binary logging is on by default, and MySQL refuses triggers from a user without the `SUPER` privilege. The migration runner connects as `argo`, while the validation in item 80 had run as `root`, so it missed this. Reproduced it with the `argo` user, then added `--skip-log-bin` to the `db` service's `command:` in `docker-compose.yml`. Added a note about this to the top of `004`. _Why: a development container needs no binary log, and the alternative flag `--log-bin-trust-function-creators=1` would have left it on._
    
84. **Reset and re-applied on `mysql:8.4`.** `docker compose down -v`, `up -d --wait`, `db:migrate` and `db:seed`. All four migrations applied, the seed ran, and both containers reported healthy. _Why: confirms the whole set builds from nothing on the real image._
    
85. **Verified the result in Adminer.** `Config` has 6 rows including `scoring.categories`, and `v_event_invariant_violations` returns 0. _Why: the seed landed, and no event violates a cross-table rule._
    

## Phase 19: UI foundation and sign-in design

86. **Reviewed the shared project snapshot and moved to UI design.** Kishan's Events, Calendar and Statistics schema was stable enough to design against while Sudip and Nabil continued their work. The React auth scaffold provided the starting point for the mockups. _This let UI work proceed while the other schema contracts were still open._

87. **Reviewed shadcn/ui references and checked the Google account flow.** Used the shadcn signup block as a layout reference for the existing React, Vite and Tailwind v4 stack. Kept the planned JavaScript component setup (`"tsx": false`). Confirmed that first-time and returning users use the same Google action, and that sign-in sets or refreshes the display name from Google, with the email prefix as a fallback. _The sign-in screen could use a single action for both cases._

88. **Locked the first light and dark palettes.** Picked sailcloth, harbor blue, sunlit gold, terracotta and sea green for the voyage-at-dawn direction. Made block studies for both themes and recorded their exact values and roles in [UI-COLOR-PALETTE.md](design/DESIGN-DECISIONS.md#color-palette). _The shared palette gives the adventure theme a consistent look across screens._

89. **Iterated on the sign-in mockup and locked the single-card layout.** Tried a split card with a worn map, then muted the parchment and added faint game-map symbols. Removed the right panel after review and centered the wordmark, “Welcome aboard,” and “Continue with Google” over a faint coastline background. [Sign-in design](design/DESIGN-DECISIONS.md#sign-in). _The Google action becomes the focal point._

## Phase 20: Signed-in page layouts and responsive drafts

90. **Made Profile the landing page after sign-in.** The approved draft puts the avatar, display name, EXP and Browse events action first, then the streak and activity heatmap. Activity Journal opens by default, with Statistics beside it. The level and streak blocks reserve space for the final progression rules. [Profile design](design/DESIGN-DECISIONS.md#profile). _A returning member can review progress, and a new member has a clear path to Events._

91. **Locked the Events browse layout.** General Events opens first, with My Events for private events, Phase and Date filters, and ongoing events above upcoming ones. Cards show schedule and participation, and lead to details. Create event exposes the configured EXP requirement where it applies. [Events design](design/DESIGN-DECISIONS.md#events). _Members can find an event to join and manage their own from the same page._

92. **Locked the private Calendar layout.** Month is the desktop default and Day is the mobile default, with Month, Week and Day controls available. Add item supports personal entries and eligible joined events, with optional reminders. [Calendar design](design/DESIGN-DECISIONS.md#calendar). _The layout accommodates both personal plans and scheduled events._

93. **Drafted the light desktop and both mobile versions of Sign-in, Profile, Events and Calendar.** Mobile uses a compact navigation menu, stacked Profile sections, a single-column Events list and the Calendar Day view. _The same core actions stay accessible at narrow widths._

94. **Locked Personal Statistics in both themes on desktop and mobile.** The Profile tab has a date-range control, session count, time logged, completion rate and points earned. It shows daily points, cumulative EXP, a general versus personal activity breakdown and a weekday-by-hour heatmap. Mobile uses a two-by-two summary grid and stacked charts. [Personal Statistics design](design/DESIGN-DECISIONS.md#personal-statistics). _The summary cards show how much activity took place, while the charts show how it changed over time._

## Phase 21: Building and merging the sign-in page

95. **Set up shadcn/ui in the Vite client on `feature/sign-in-page`.** Used the Radix Lyra preset with a neutral base and JavaScript output (`"tsx": false`). Added `components.json`, the shared `cn()` helper, and the `Button` and `Card` components. _The existing Tailwind v4 setup and `@/` alias gave the client a place to put shared UI components._

96. **Fixed lint errors in the generated components.** Removed unused React imports from `button.jsx` and `card.jsx`, and kept `buttonVariants` local to `button.jsx` to satisfy the Fast Refresh rule. Client lint, the production build and `git diff --check` passed at the setup checkpoint. _The generated components now follow the same lint rules as the rest of the client._

97. **Rebuilt `/login` with the approved single-card layout.** Used `Card` and `CardContent` for the wordmark, gold rule, “Welcome aboard” heading and existing Google sign-in action. Added light and dark colors, a 604 by 418 px desktop card and smaller type and spacing on mobile. Checked the card in DevTools after the first pass showed dark text and a wrapped heading, then applied the palette's text color directly to the card and adjusted its width and type. _The card now follows the approved palette, and the desktop heading fits on one line._

98. **Refined the coastline and widened the Google button.** Added shorter shoreline segments and small islands around the edges, then moved the SVG into `SignInCoastline.jsx` so `LoginPage.jsx` stays focused on the form. Set the Google button to `large` with a 240 px minimum width. Google can show a personalized account label when it recognizes the browser session. _The coastline stays faint around the card, and the button fits within the mobile layout._

99. **Merged the sign-in redesign into `main` through pull request #2.** Committed the client changes as `feat(client): redesign the sign-in page` (`1e1f4d7`), pushed `feature/sign-in-page`, and synced local `main` after merge commit `c26a1ce`. _The shared shadcn setup and approved sign-in layout are now available for the signed-in pages._

## Phase 22: Building the default Profile page

100. **Replaced the temporary home screen with Profile on `feature/profile-page`.** Kept `/` inside `ProtectedRoute` and used the existing auth context for the member's display name, Google avatar, EXP and sign-out action. Added an initials fallback, light and dark colors, and responsive shadcn cards. Events, Calendar, Leaderboard, Friends and Browse events are displayed as disabled controls until their routes exist. _Profile became the landing page after sign-in through the existing redirect._

101. **Connected the Activity Journal to `v_session_facts`.** Added `GET /api/v1/profile/journal` for the ten most recent ended sessions, with the event title, Dhaka date, status, time and points. The route uses the signed-in member's ID. Verified the empty response while signed in and the `401` while signed out, then wired up loading, retry, empty and session-row states. _The journal opens by default and can show real history as sessions are recorded._

102. **Connected the calendar heatmap and streak summary.** The heatmap counts ended sessions across the latest 365 Dhaka days. The streak endpoint reads the stored current count, longest count and last qualifying date, with zero counts for a member without a streak row. Moved the heatmap's clock read into the React Query fetch after ESLint flagged `Date.now()` during render. Verified the empty heatmap and zero streak in the browser. _The overview can display recorded activity while the session flow owns streak updates._

## Phase 23: Adding Personal Statistics and merging Profile

103. **Added the Statistics tab beside Activity Journal.** Used Radix Tabs from the existing client dependencies and kept the journal selected by default. Added 30- and 90-day ranges for sessions, time logged, completion rate and points earned. Completion rate uses completed sessions divided by all ended sessions and displays a dash when there are none. _The range control gives all the summary cards the same date window._

104. **Built the Statistics charts and breakdowns on the same endpoint.** Added one row per Dhaka day for Points by day and the running total of EXP earned in the selected range. Added general versus personal session counts and a weekday-by-hour heatmap based on session start time. The daily charts include a table of exact values, and the Statistics panels have empty states. _The date selector updates the summary, charts and breakdowns together._

105. **Merged Profile and Personal Statistics through pull request #3.** Ran the client lint and production build checks, and verified the empty-account views and Statistics range responses during development. The default view (`08f54f3`) and Statistics (`2cefcab`) landed on `main` in merge commit `4b155fc`. Synced local `main` and deleted the local and remote sign-in and Profile feature branches. _Both Profile views ship together, with populated activity states still to verify using recorded sessions._

## Phase 24: Session timer and Journal integration

The entries below summarize Sudip’s `Session.md` handoff for `feature/session-timer` at commit `6c4232b`. The handoff reports 14 new and seven edited files. These entries describe that branch revision. In the 11 December snapshot, migration 005 creates the preset table and adds the optional preset reference to Session. The Journal displays the event title, and deleting an eligible ended session removes its database row.

106. **Added timer presets and stored session details.** Migration `005_sudip_timer.sql` added the `TimerPreset` table and, in Sudip’s handoff, the fields `preset_id`, `session_name`, `break_minutes`, and `deleted_at` on `Session`. Members can keep up to three named timers, with work lasting at least one minute and breaks no longer than the work period. _Copying the name and break duration when a session starts preserves those details after a preset is edited._

107. **Configured the shared Pomodoro event and timer limit.** The seed set `session.max_planned_minutes` to 240 minutes. It creates the shared event once an administrator exists. The timer uses the existing event phase view and participant records. _Every work session needs an event, and the timer can share the event and membership data used elsewhere in the app._

108. **Built server-side rules for starting and finishing sessions.** The service uses database transactions and distinguishes full completion from ending early. The server caps the recorded end at the planned time and rounds the partial completion ratio down. A timer request can close a session that remained marked active after the planned end. _A stale browser tab should not leave a member unable to start another session or add time beyond the planned work period._

109. **Centralized completion in one service operation.** Both manual completion and automatic expiry go through `finishSession`. Sudip identified this as where scoring would be added. _The different ways a session finishes can use the same award logic once progression is connected._

110. **Exposed the timer and session operations through the API.** The authenticated routes under `/api/v1/timer` and `/api/v1/sessions` load timer state, manage presets, and start, end, or remove eligible sessions. The controller validates inputs, and the preset repository locks changes when enforcing the three-preset limit. _Validation gives the client predictable errors, and the database lock protects the limit when requests arrive together._

111. **Built the protected timer page.** The `/timer` page displays a countdown, preset forms, work and break controls, and a summary of the last session. It sends the finish request when the countdown reaches zero and shows the countdown in the browser tab. The navigation gained a Pomodoro link. _Members can set up and use their timers from one screen._

112. **Connected timer records to the Activity Journal.** The Journal prefers the copied session name when present and omits sessions marked deleted. The handoff describes removal of the latest eligible past session while preserving score history. _The Journal can show the member’s own timer label and respect session removal._

113. **Recorded what was done locally.** Sudip reported promoting a local account to admin, creating the Pomodoro event, and applying the migration changes by hand in that local database. The handoff distinguishes those actions from the files in the branch. _Local database changes do not travel with the commit, so another checkout needs its own setup._

## Phase 25: Planning the Session tab

114. **Agreed to broaden the Pomodoro tab into a Session tab.** The first pass covers the navigation label and page layout around Sudip's timer and session controls. _The page can serve as the place for session operations while the team discusses how different modes should work._

115. **Deferred session types for discussion with Sudip.** The proposal is to record Pomodoro and Deep Work as distinct session types and let each event choose which types it supports. The current timer starts sessions under the shared Pomodoro event, and preset names and durations do not define a session type. Review the event rules, session start API and treatment of existing records with Sudip before changing the schema or session flow. _The proposal affects the session logging contract that Sudip built._

## Phase 26: Building Events and connecting it to Calendar

By this phase the Calendar page was already available. The original build log records its Month, Week, and Day views, personal entries, linked events, and in-app reminders, but gives no separate date or merge identifier for its implementation.

116. **Opened the Events page on `feature/events-page`.** Added protected `/events`, enabled Events in the signed-in nav and Browse events on Profile, and reused the Calendar page width and colors. Built the General Events and My Events tabs, Phase and Date filters, and responsive cards with Dhaka schedules and a Joined label. _Members can browse general events and find their private events from the same page._

117. **Connected the list and detail pages to `v_event_list`.** Added authenticated `GET /api/v1/events` and `GET /api/v1/events/:eventId`, using the same visibility rule for both. Fixed a MySQL collation error by casting the phase comparisons to binary in the filter and sort. Applied the existing seed with a local admin and verified that Pomodoro appeared as an ongoing event. _A direct link uses the same privacy rules as the browse list._

118. **Added event details and membership actions.** The detail page shows the schedule, organizer, rules and scoring options. Pomodoro explains that the work duration is chosen in the timer. Join and Leave update the existing participant row, and the client refreshes the Events and Calendar queries after a membership change. _Calendar can use the same membership record to decide which scheduled events a member can link._

119. **Built Create event around the existing permissions and presets.** Added creation options for the form, enforced the configured EXP threshold for members, and limited general-event creation to admins. The create transaction saves a general event with its config or a personal event with its preset choices and creator membership. Confirmed that the Study Sprint test request returned `201`. _The server sets point values from the configured presets and saves the required rows together._

120. **Added creator controls for editing and removing events.** The edit form reuses the creation fields and prefills the current values. A started personal event still accepts title and objective edits, with its schedule and presets locked. Removal deletes events without sessions and archives events with session history. The shared Pomodoro event is protected because the timer uses its event ID. Fixed a detail-page error by keeping `difficultyKey` in the personal-event response. _The management flow preserves session history and the timer's shared event._

121. **Completed the Calendar round trip with a scheduled general event.** Joined an event, linked it in Calendar, and used View event on the linked entry to reopen its detail page. Confirmed that a schedule change updated the existing entry and that leaving the event hid it from Calendar. _The Calendar entry follows the event's schedule and membership._

122. **Passed the final checks and merged Events into `main`.** Completed client lint, the production build, server syntax checks and the Git whitespace check, then merged the `feature/events-page` pull request. _Events and its Calendar integration are available on `main`._

## State at the end of the recorded timeline

- Google Sign-In works end to end: token verification, find-or-create by `google_sub`, MySQL-backed session in an httpOnly cookie, `/auth/me`, `/auth/logout`, `requireAuth` and `requireRole`.
- The responsive shadcn sign-in page lands on protected Profile at `/`. Activity Journal opens by default, with the streak summary, calendar heatmap and Personal Statistics available through member-scoped endpoints.
- One admin account exists, set by hand.
- The tables for Events, Calendar and Statistics are redesigned, tested and applied locally, with their four views and six triggers. These changes are on `main` in `a7efc57`.
- `003_views.sql` and `004_triggers.sql` hold only those objects so far.
- First-draft UI references exist for the shared palette, Sign-in, Profile, Events, Calendar and Personal Statistics. Desktop and mobile mockups cover both themes.
- Calendar is on `main` with Month, Week and Day views, personal items, links to eligible joined events, and in-app reminders.
- Events browsing, details, membership and management are on `main`. The final checks passed and the Calendar round trip is verified. Archiving an event with actual session history still needs a suitable test event.
- Sudip's timer starts sessions under the seeded general Pomodoro event. The 11 December snapshot exposes the timer at `/timer` and includes a mockup for the broader Session tab. Profile level and next-level progress still await the progression rules.

## Work still open at this checkpoint

- Confirm the level formula and the points-to-EXP rule, then connect session completion to score awards, EXP, and streak updates. Sudip’s handoff supplies the configured 240-minute timer limit, and the available source snapshot documents lazy expiry at the planned end.
- Verify progression with populated Journal and Statistics views, check the weekly overtime save, and test event archiving with actual session history.
- Finish the Leaderboard and Friends flows and verify that a season rollover preserves the final standings. The season rollover is listed as planned in Kishan’s log. Migration number `005` is already used by the timer work.
- Bring the entity descriptions and ER diagram into line with the implemented schema. Rehearse clean setup and the full lab demo with Google sign-in. The source records contain no final submission, demo result, or Alpha completion date.

## Sources

- Kishan’s original project document and build log, `CSE370-Project_The-Argonauts.md` (external source)
- Sudip Saha’s supplied `Session.md` handoff for `feature/session-timer` at `6c4232b`
- Earlier source snapshot, `repo_202612050241.7z` (external archive)
