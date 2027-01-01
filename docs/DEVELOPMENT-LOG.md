# The Argonauts development log

Alpha 0.0

30 October 2026 – 1 January 2027 · [Current project guide](PROJECT.md) · [Database changes](design/database/SCHEMA.md)

Entries describe the decisions in effect at the time. For the current rules, see [Design decisions](design/DESIGN-DECISIONS.md). Entries 1–122 cover kickoff through Events. The dated note records the social features between handoffs. Entries 123–164 follow Sudip’s work through PR #9. Entry 165 describes a separate local branch. Entries 166–168 record later changes. See [integration through M5](#integration-through-m5) for the 28 December snapshot and [after the course](#after-the-course) for later work.

## Project kickoff

1. **Initialized The Argonauts on 30 October 2026.** The project set out to help users turn logged activity into consistent progress and to deliver a working CSE370 lab project. _The Alpha centered on a personal workflow the team could build and demonstrate._

2. **Agreed on the nine-feature Alpha scope.** The team kept personal activity tracking and limited Friends functionality in Alpha and deferred guilds, collaborative events, and badges to Beta. _The scope kept the initial build focused on logging work, seeing progress, and comparing seasonal results._

3. **Assigned three features to each contributor.** Kishan took Events, Calendar, and Personal Statistics. Sudip took Session Logging, Streaks, and Scoring & EXP. Nabil took Activity Journal, Global Seasonal Leaderboard, and Friends. The team shared schema review, integration, testing, and documentation. _Each feature had an owner while the team shared responsibility for how they fit together._

## Phase 1 · Design review

4. **Reviewed the draft ER diagram.** Found missing entities (Badge/UserBadge), `activity_log` that should be `CalendarEntry`, missing `User` columns (`google_sub`, `avatar_url`, `discord_id`), typos, and inconsistent naming. _Cheaper to fix on paper than in SQL._
5. **Explained how to build the relational schema.** Map entities to tables by hand, normalize, write DDL, then verify visually (draw.io, MySQL Workbench, Adminer). _No ORM is allowed, so hand-written SQL migrations are the source of truth._
6. **Outlined what `001_init.sql` will contain.** 14–15 tables in dependency order, with PKs, FKs, `ON DELETE` choices, CHECK and UNIQUE constraints. Indexes, views, triggers and procedures go in later files. _Keeps each migration small and ordered._

## Phase 2 · Repo and tooling

7. **Fixed the first push.** `README.md` was never staged, so no commit existed and `main` didn't exist. Ran `git add`, `commit`, `push`. _Git only commits staged files._
8. **Switched the remote from HTTPS to SSH.** `git remote set-url origin git@github.com:...`. _HTTPS prompts for a password even when an SSH key is set up._
9. **Created the folder structure.** `client`, `server`, `shared`, `db/migrations`, `e2e`. _Matches the layout in the project doc._
10. **Created the root `package.json`.** It uses npm workspaces and shortcut scripts. _One `npm install` for all packages, and shared commands from the root._
11. **Created `.gitignore`.** _Keep `node_modules`, `.env` and build output out of git._
12. **Created `.env.example` and a local `.env`.** _The template tells teammates which variables exist, while the real file (ignored) keeps secrets off GitHub._
13. **Adapted commands to fish.** Fish has no heredocs, so files were made with `printf` or an editor. _Bash-style commands failed in the terminal._
14. **Agreed on Conventional Commits.** `type(scope): description`. _A readable history and an easy source for documentation later._

## Phase 3 · Database

15. **Wrote `docker-compose.yml`.** MySQL 8.4 (utf8mb4, UTC) plus Adminer, with a persistent volume. _Everyone gets an identical database with no local MySQL install._
16. **Installed the Docker Compose plugin.** `docker compose` was an unknown command. _The plugin is packaged separately on many Linux distros._
17. **Started the containers and logged in to Adminer.** _To confirm the database works before writing code against it._

## Phase 4 · Server foundation

18. **Created `server/` with its own `package.json`, and installed Express, mysql2 and dotenv.** _Express is the API, mysql2 is the raw-SQL driver, and dotenv loads `.env`._
19. **Wrote `config/env.js`.** It loads the root `.env` and exports one `env` object. _All configuration lives in one place._
20. **Wrote `db/pool.js`.** A connection pool with `timezone: 'Z'`. _Connections are reused, and all timestamps are UTC._
21. **Wrote `app.js`, `server.js` and a `/api/v1/health` route.** _Proves the server can reach MySQL, and the app/server split lets Supertest import the app later._
22. **Wrote `withTransaction.js`.** _Score records, EXP and season resets must all succeed or all roll back._
23. **Wrote `db/run-migrations.js`.** It records applied files in a `schema_migrations` table and skips them next time. _Numbered migrations run once, in order, and are safe to re-run._
24. **Fixed `ECONNREFUSED` on the migration run.** The MySQL container wasn't running, so `docker compose up -d` solved it. _Nothing was listening on port 3306._

## Phase 5 · Team onboarding

25. **Wrote a setup guide for Linux/fish users, then a macOS version.** Prerequisites, clone, install, env, Docker, Adminer, API check, workflow and troubleshooting. _Teammates should reproduce the environment in minutes. It can go into `README.md`._
26. **Wrote setup guides for Windows and CachyOS, and aligned all three with the real repo.** Scripts renamed to `db:migrate`, `db:seed`, `dev:server`, `dev:client`. API port corrected to 4000. Adminer login corrected to server `db`. Startup changed to `docker compose up -d --wait`. _Guides that name the wrong script or port fail on the first step for a teammate._

## Phase 6 · Schema design decisions

27. **Reviewed the proposal and the dev doc against each other.** The two documents agree on features, owners, entities and rules. The draft SQL did not: missing `User` columns, cascades that would destroy score history, missing UNIQUE constraints, no planned duration on `Session`, and several rules left undefined. _Cheaper to fix on paper than after three people code against the tables._

28. **Set the initial schema rules.** Later revisions changed eligibility, deletion and streak qualification.

    - Personal-event scores do not count toward the global leaderboard (they still earn EXP).
    - Every session belongs to an event, so `Session.event_id` and `ScoreRecord.session_id` are NOT NULL.
    - Completion ratio is elapsed ÷ planned, capped at 1, so `Session.planned_seconds` is required.
    - The tag lives on `Session`, set after the session ends.
    - `EventType` means origin: `general` or `personal`.
    - Events that have started are soft-deleted (`archived_at`). Events that have not started can be hard-deleted.
    - A streak qualifies on a completed session at or above a configurable ratio. The overtime-save week is the ISO week in Asia/Dhaka.
    - If B→A is pending and A sends A→B, the request is accepted automatically.
    - Scoring and streak settings live in a `Config` table, with per-event overrides only in `GeneralEventConfig`.

    _Each of these changes table structure, so they had to be fixed before writing SQL._

29. **Resolved a conflict between two decisions.** An explicit `Event.scope` column duplicated "event type is general or personal", so `scope` was dropped and `EventType` carries the origin. Pomodoro is a general event identified by its `GeneralEventConfig`. _One source of truth for what kind of event it is._

30. **Made further decisions while drafting.**

    - Declining or cancelling a friend request deletes the row, so friendship status is only `pending` or `accepted`.
    - A session that has a score cannot be deleted. Admins revoke the score and the session stays.
    - There is no user deletion in Alpha, so every foreign key to `User` is `RESTRICT`.
    - Calendar entries linked to a hard-deleted event are deleted with it.
    - `Event.tag` was dropped.
    - Login sessions live in their own `http_sessions` table.

    _History-bearing tables must never cascade away, and the names must not clash with the work-session table._


## Phase 7 · Schema files

31. **Wrote `001_init.sql`.** 15 tables: `User`, `EventType`, `Season`, `Event`, `ScoreCategory`, `GeneralEventConfig`, `EventParticipant`, `Session`, `ScoreRecord`, `Streak`, `CalendarEntry`, `LeaderboardEntry`, `Friendship`, `Config`, `http_sessions`. It uses `BIGINT UNSIGNED` keys, UTC `DATETIME`, CHECKs on status columns, and `RESTRICT` where history matters. Rules enforced in the schema itself:

    - one active season at a time, and one active session per user (generated-column unique keys)
    - one participation row per user per event
    - one score per session, and one leaderboard row per user per season
    - one friendship row per unordered pair of users, and no self-friending
    - ratio between 0 and 1, and consistent revoke fields

    _Constraints in the database protect the data however the app code behaves._

32. **Wrote `002_indexes.sql`.** Indexes for the leaderboard, history, calendar and event listing queries. _Foreign keys and UNIQUE constraints already index themselves, so only query-driven indexes are added._

33. **Wrote `seed.sql`.** Reference data only: event types `general` and `personal`, one active season, and five `Config` rows (scoring exponent, streak qualifying ratio, streak breakpoints, overtime saves per week, event-creation EXP threshold). It is safe to re-run. It creates no users, because the first admin signs in with Google and is promoted by hand. _A known starting state after every reset._

34. **Validated the files on MySQL 8.0 before sharing.** All tables build cleanly and the seed runs twice without duplicating rows. Attempts to break the rules were rejected: self-friend, reverse-direction duplicate friend, second active season, second active session, ratio above 1, second score per session, half-filled revoke, and deleting a scored session. Hard-deleting an unstarted event removed its participants and calendar entries. _The Friendship functional index and the CHECKs on foreign-key columns are version-sensitive, so they were tested rather than assumed._


## Phase 8 · Applying the schema

35. **Hit a port conflict on 8080.** Steam's web helper was using the port, so Adminer would not start and the `db` container was cancelled with it. Stopped Steam. The planned fix is `"${ADMINER_PORT:-8080}:8080"` with a local override in `.env`. _Each person can resolve a local conflict without changing the shared file._
36. **Found the scripts in the wrong place.** `db:migrate` and `db:seed` were in `server/package.json`, where their paths resolve inside `server/`. They belong in the root `package.json`, with `db:seed` added there. _Workspace scripts run from the workspace folder._
37. **Moved `seed.sql` out of `db/migrations/`.** A migration runner executes every `.sql` file in its folder, so the seed would have been applied and recorded as a migration. It now lives at `db/seed.sql`. _Structure and data are separate steps._
38. **Fixed `PROTOCOL_CONNECTION_LOST` on the first migrate.** On a fresh volume MySQL starts, shuts down and starts again, and the runner connected during the restart. Fixed with `docker compose up -d --wait` (the healthcheck was already in place) and a connection retry in `run-migrations.js`. _`up -d` returns before the database is ready._
39. **Verified the result in Adminer.** 16 tables (the 15 from `001` plus `schema_migrations`). `EventType` has about 2 rows, `Season` about 1, `Config` about 5, and `schema_migrations` about 2. _Confirms the migrations and seed ran from nothing._
40. **Reviewed the repo code.** Confirmed `multipleStatements: true` is already set, the API port is 4000, and `client/` and `shared/` are listed as workspaces but do not exist yet. _To make the guides and the next steps match what is actually in the repo._

## Phase 9 · Google Cloud setup

41. **Created the Google OAuth client.** New Google Cloud project, consent screen set to External, and a "Web application" client with authorized JavaScript origins `http://localhost:5173` and `http://localhost`. No redirect URIs. Teammates added as test users. _Sign-in uses the Google Identity Services ID-token flow, where the browser gets a signed token and the server verifies it. That needs only the public Client ID._
42. **Confirmed the client secret is not needed.** It is only used by the redirect-based authorization code flow, so it stays out of `.env`, the docs and git. _Nothing in the Alpha plan calls Google APIs on a user's behalf._
43. **Put `GOOGLE_CLIENT_ID` in the root `.env`.** _The server checks every token's audience against it._

## Phase 10 · Auth dependencies and config

44. **Installed `google-auth-library`, `express-session` and `express-mysql-session` in `server`.** _Token verification, the session middleware, and a session store that writes to the `http_sessions` table from `001_init.sql`._
45. **Cleared the `npm audit` warnings without `--force`.** `express-mysql-session` carried its own nested `mysql2@3.10.2`, flagged as vulnerable. Added `"overrides": { "mysql2": "^3.24.6" }` to the root `package.json`, deleted `node_modules` and `package-lock.json`, and reinstalled. `npm ls mysql2` now shows one version. _`npm audit fix --force` would have downgraded `express-mysql-session` to an older major version. The first nested override and a plain `npm install` did nothing because the old copy was still locked._
46. **Generated a real `SESSION_SECRET`.** `crypto.randomBytes(32)` as hex, each developer makes their own. _The placeholder `change-me` must never sign real cookies._
47. **Extended `config/env.js`.** Added `nodeEnv`, `sessionSecret` and `googleClientId`, plus a `required()` helper that throws `Missing required env var: <name>` at startup. _A missing value should stop the server immediately instead of failing later with a confusing auth error._

## Phase 11 · Sessions

48. **Wrote `middleware/session.js`.** `express-session` with an `express-mysql-session` store that reuses the existing pool, `createDatabaseTable: false`, table `http_sessions`, 7-day expiry and expired-row cleanup. The cookie is `argo.sid`, httpOnly, `SameSite=Lax`, and `secure` in production. `saveUninitialized: false`. _The schema already owns the table, and anonymous visitors should not create rows._
49. **Fixed `Error: secret option required for sessions`.** The new `env.js` had not been saved yet, so `env.sessionSecret` was `undefined`. _With the `required()` helper in place, this now fails at startup with a clear message._
50. **Fixed `ECONNREFUSED ::1:3306`.** The MySQL container was not running. `docker compose up -d --wait` brought it back, and the `dbdata` volume kept the tables. _Nothing was listening on port 3306, the same cause as item 24._
51. **Fixed `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED`.** Added `allowPublicKeyRetrieval: process.env.NODE_ENV !== 'production'` to the `db` block in `env.js`. Both the pool and the migration runner spread `env.db`, so one line covers both. _MySQL 8.4 uses `caching_sha2_password`, and the newer `mysql2` refuses to fetch the RSA key over a non-TLS connection unless told to. That is acceptable for a local Docker database and is off in production._

## Phase 12 · Google login on the server

52. **Wrote `repositories/userRepository.js`.** `findByGoogleSub`, `findById` and `upsertFromGoogle`. The upsert is a single `INSERT ... ON DUPLICATE KEY UPDATE` that refreshes email, display name and avatar but never `role` or `exp`. _Two simultaneous first logins cannot both insert, and a manual admin promotion survives re-login._
53. **Wrote `services/authService.js`.** It verifies the ID token with `google-auth-library` using `audience: GOOGLE_CLIENT_ID`, requires a verified email, throws `InvalidTokenError` on failure, then upserts and returns the user. Users are matched on `google_sub`, not email. _The audience check rejects tokens minted for another app, and `sub` never changes while email can._
54. **Wrote `controllers/authController.js` (`googleLogin`).** Zod validates the body (`credential`), returns 400 for a bad request and 401 for a bad token, and regenerates the session id before storing `userId`. _Regenerating on login prevents session fixation, and Express 5 forwards any other rejected promise to the error handler._
55. **Wrote `routes/authRoutes.js` and mounted it at `/api/v1/auth`.** Tested with `curl`: an empty body returns 400 `invalid_request`, a fake token returns 401 `invalid_token`, and neither creates a row in `http_sessions`. _A real token needs the browser, but the failure paths can be proven now._
56. **Wrote `middleware/auth.js`.** `requireAuth` reloads the user from the database on every request and destroys sessions that point at a missing user. `requireRole(...roles)` returns 403 for the wrong role. _A role change takes effect on the next request with no re-login._
57. **Added `me` and `logout` handlers.** `GET /auth/me` (guarded, `Cache-Control: no-store`) and `POST /auth/logout` (destroys the session, clears the cookie, returns 204, safe to call twice). Verified with `curl`: `/me` returns 401 and `/logout` returns 204 with the cookie cleared. _The client needs a way to ask who is signed in and to sign out._

## Phase 13 · Client scaffold

58. **Created `client/` with the Vite React template and Tailwind v4.** Replaced `vite.config.js` with the React and Tailwind plugins, the `@` alias, port 5173 with `strictPort`, and a dev proxy sending `/api` to `http://localhost:4000`. Added `jsconfig.json` and removed the template leftovers. _The proxy makes the browser and the API same-origin, so the session cookie works with no CORS setup, and `strictPort` keeps the origin matching Google Cloud._
59. **Fixed `Cannot find package '@tailwindcss/vite'`.** The Tailwind install had not run. `npm install tailwindcss @tailwindcss/vite -w client` fixed it. _The config imported a package that was never installed._
60. **Ran the API and client in two terminals.** `npm run dev:server` stays in the foreground, so a second command in the same terminal never started. _Each dev process needs its own terminal._
61. **Confirmed ESLint in `client/`.** The Vite template already ships it with the react-hooks and react-refresh plugins, and `npm run lint -w client` is clean. Server ESLint and Prettier are still not set up. _The project doc asks for `eslint-plugin-react-hooks`, which the template covers._

## Phase 14 · Client auth and Google button

62. **Built the client auth plumbing.** `lib/api.js` (a `fetch` wrapper with `ApiError`), `lib/queryClient.js`, `auth/authContext.js`, `auth/AuthProvider.jsx` (asks `/auth/me` on load via TanStack Query, and a 401 means "logged out", not an error), `auth/ProtectedRoute.jsx`, plus `LoginPage`, `HomePage`, `App.jsx` routes and `main.jsx`. _Every page can ask `useAuth()` who is signed in, and private routes redirect to `/login`._
63. **Verified the skeleton before adding the button.** `/` redirected to `/login`, `GET /auth/me` returned 401 in the Network tab (the expected result), and lint was clean. _Prove the routing and the 401 handling before adding Google to the mix._
64. **Added the Google Sign-In button.** Installed `@react-oauth/google`, added `VITE_GOOGLE_CLIENT_ID` to `.env` and `.env.example`, set `envDir` in `vite.config.js` to read the repo-root `.env`, wrapped the app in `GoogleOAuthProvider`, and added `GoogleLogin` to `LoginPage`. _Vite only exposes `VITE_` variables to the browser, so `SESSION_SECRET` stays server-side. The client ID is public._
65. **Tested the full login flow.** Sign-in with a test-user account landed on the Welcome page. A refresh stayed signed in, `GET /auth/me` returned 200, the `User` and `http_sessions` tables each gained a row, and signing out removed the session row. _Confirms token verification, the upsert, the session store and the cookie all work together._
66. **Promoted the first local administrator.** In Adminer, changed the signed-in account’s role to `admin`. A refresh showed the new role without another sign-in.

## Phase 15 · Git and merge

67. **Checked local files before committing.** Confirmed that Git ignores `.env` and `node_modules` and that `.env.example` contains placeholders. _This keeps the local session secret out of version control._
68. **Committed in three Conventional Commits and pushed.** `docs:` for the setup guides, `feat(auth):` for the server auth, `feat(client):` for the scaffold with the lockfile. _A readable history that doubles as a source for documentation._
69. **Merged `feature/schema-001` into `main` through pull request #1.** Merge commit `16dc85c`, 39 files changed, no `.env` or `node_modules` in the diff. Local `main` pulled and verified. _A pull request leaves a record and shows exactly what lands on `main`._

70. **Deleted the merged branch** locally and on GitHub.
## Phase 16 · Design review of the events, calendar and statistics tables

71. **Reviewed the project doc against the repo.** The entity tables no longer matched `001_init.sql` (`Event.tag`, `ScoreRecord.event_id` and the old calendar columns were still listed, and the early draft SQL was still in the doc). "Event results award score" cannot work, because `ScoreRecord.session_id` is `NOT NULL`, so every score comes from a session. Stuck `active` sessions, which block the one-active-session-per-user key, were noted for the session owner. _Lock one feature group's tables first, so the other two owners can build on stable ground._

72. **Listed 18 issues in the Events, Calendar and Statistics tables and ranked them.** The structural ones were: creators could author their own scoring rules, cross-table rules that a CHECK cannot express, no agreed contract with the other owners, calendar entries that copied event data, a `CASCADE` foreign key that blocks a CHECK, fuzzy delete versus archive rules, and undefined visibility for personal events. The rest were smaller (EXP threshold, shared stats query, edit rules, status values, JSON validation, open-ended events, privacy, reminders, doc drift, housekeeping, performance). _The issues that change table structure had to be settled before any DDL was written._

73. **Chose the recommended fix for each structural issue.**

    - Creators pick presets (`duration`, optional `difficulty`). The point values live in `Config` and only admins edit them.
    - Cross-table rules are enforced in the create/update transaction, backed by triggers, and checked by a view that must always be empty.
    - Linked calendar entries store only `(user_id, event_id)`. Title and times are read live from `Event`, and reminders are minute offsets.
    - `CalendarEntry.event_id` becomes `RESTRICT`, and hard-deleting an event deletes its linked entries first, in the same transaction.
    - An event is hard-deleted only if it has no sessions. Otherwise it is archived.
    - Personal events are private to their creator, who is auto-joined.
    - The creation threshold drops to 50 EXP, and admins are exempt.

    _Each choice removes an exploit, a stale copy, or a rule the database could not otherwise protect._

74. **Made further decisions on edit rules, status and statistics.**

    - Scoring changes affect future sessions only, because `ScoreRecord` stores the points at award time.
    - After a personal event starts, only the title and objective stay editable.
    - Status stays a control field (`draft`, `active`, `closed`). The phase (upcoming, ongoing, ended, archived) is derived at read time, and cancelling an event means archiving it.
    - Open-ended events cannot be added to the calendar.
    - Statistics are live queries over one shared view, with the Dhaka day taken as `started_at + 6 hours`. Stats endpoints take no user id.
    - Reminders are in-app only.

    _A few rules each needed one answer, so the other owners do not have to guess._


## Phase 17 · Rewriting the tables and adding views and triggers

75. **Rewrote four tables in `001_init.sql`.** `Event` gains `updated_at` and a CHECK that archived rows are closed. `ScoreCategory` becomes `(category, option_key)` with a unique key per event and category. `GeneralEventConfig` gains a CHECK that both JSON columns are objects. `CalendarEntry` gets a nullable title and times, `reminder_offset_min`, and a CHECK that a row is either a personal entry or a linked entry. The other eleven tables are unchanged. _The files were not frozen yet, so editing in place was cheaper than a corrective migration._

76. **Updated `002_indexes.sql` and `seed.sql`.** Dropped `idx_event_creator` and `idx_session_event`, because MySQL had already created an index for each of those foreign keys. The seed now has six `Config` rows: the `scoring.categories` presets are added and `events.min_exp_to_create` goes from 100 to 50. It is still safe to re-run. _Item 32 said only query-driven indexes are added, and these two were not._

77. **Wrote `003_views.sql` with four views.** `v_event_list` (derived phase and participant count), `v_calendar_items` (personal and linked entries in one shape, with the reminder time computed), `v_session_facts` (one row per session, revoked scores counted as zero, Dhaka date, hour and weekday), and `v_event_invariant_violations`. _The calendar, the statistics and the other owners' features each need one shared query, so their numbers cannot disagree._

78. **Wrote `004_triggers.sql` with six triggers.** Only admins create general events. Personal events need an end time. Event type and creator never change. A config row belongs only to a general event. A score category belongs only to a personal event, and only from an existing preset. Only the creator can join a personal event. The last one sits on `EventParticipant`, which belongs to the session owner, because it enforces the visibility rule. _The service validates first, but the database should refuse bad rows even when the app has a bug._

79. **Wrote the design lock document.** Rules, JSON shapes, the contract for the session and leaderboard work (session options as `{minutes, points}`, when a session may start, which scores count for the leaderboard), four open questions for the session owner, and replacement entity-table rows. _The other two can build against one page instead of guessing from the SQL._


## Phase 18 · Validating and applying

80. **Validated the files on MySQL 8.0 before applying them.** About 20 attempts to break the rules were rejected: a member creating a general event, a personal event with no end time, an invented score preset, a category on a general event, a config on a personal event, another user joining a personal event, a non-object scoring config, changing an event's type, an archived row that was still active, three malformed calendar rows, a calendar event linked twice, deleting an event that still had a linked entry, and deleting an event that had a session. The valid cases passed, including a personal event with categories and a creator row, and the transaction delete (entries first, then the event). _The CHECKs on foreign-key columns and the JSON path in the preset trigger are version-sensitive, so they were tested rather than assumed._

81. **Tested the views with sample data.** A session started at 18:30 UTC lands on the next Dhaka day. Revoking a score zeroes its points and EXP in `v_session_facts`. A linked calendar entry follows a rescheduled event, including its reminder time, and disappears when the user leaves or the event is archived. The violations view caught all three deliberately broken events. _The views are what the pages will read, so they were checked with real rows._

82. **Hit the 8080 port conflict again on the first reset.** The `db` container started, but Adminer did not. Closed the program using the port, and the compose file did not change. The `ADMINER_PORT` override planned in item 35 is still not in the file. _The conflict is local to one machine, but the shared file is still the one place to fix it for everyone._

83. **Fixed `ER_BINLOG_CREATE_ROUTINE_NEED_SUPER` (1419) on `004_triggers.sql`.** Migrations `001` to `003` applied, then `CREATE TRIGGER` failed. Binary logging is on by default, and MySQL refuses triggers from a user without the `SUPER` privilege. The migration runner connects as `argo`, while the validation in item 80 had run as `root`, so it missed this. Reproduced it with the `argo` user, then added `--skip-log-bin` to the `db` service's `command:` in `docker-compose.yml`. Added a note about this to the top of `004`. _A development container needs no binary log, and the alternative flag `--log-bin-trust-function-creators=1` would have left it on._

84. **Reset and re-applied on `mysql:8.4`.** `docker compose down -v`, `up -d --wait`, `db:migrate` and `db:seed`. All four migrations applied, the seed ran, and both containers reported healthy. _Confirms the whole set builds from nothing on the real image._

85. **Verified the result in Adminer.** `Config` has 6 rows including `scoring.categories`, and `v_event_invariant_violations` returns 0. _The seed landed, and no event violates a cross-table rule._


## Phase 19 · UI foundation and sign-in design

86. **Reviewed the shared project snapshot and moved to UI design.** Kishan's Events, Calendar and Statistics schema was stable enough to design against while Sudip and Nabil continued their work. The React auth scaffold provided the starting point for the mockups. _This let UI work proceed while the other schema contracts were still open._

87. **Reviewed shadcn/ui references and checked the Google account flow.** Used the shadcn signup block as a layout reference for the existing React, Vite and Tailwind v4 stack. Kept the planned JavaScript component setup (`"tsx": false`). Confirmed that first-time and returning users use the same Google action, and that sign-in sets or refreshes the display name from Google, with the email prefix as a fallback. _The sign-in screen could use a single action for both cases._

88. **Locked the first light and dark palettes.** Picked sailcloth, harbor blue, sunlit gold, terracotta and sea green for the voyage-at-dawn direction. Made block studies for both themes and recorded their exact values and roles in [UI-COLOR-PALETTE.md](design/DESIGN-DECISIONS.md#color-palette). _The shared palette gives the adventure theme a consistent look across screens._

89. **Iterated on the sign-in mockup and locked the single-card layout.** Tried a split card with a worn map, then muted the parchment and added faint game-map symbols. Removed the right panel after review and centered the wordmark, “Welcome aboard,” and “Continue with Google” over a faint coastline background. [Sign-in design](design/DESIGN-DECISIONS.md#sign-in). _The Google action becomes the focal point._

## Phase 20 · Signed-in page layouts and responsive drafts

90. **Made Profile the landing page after sign-in.** The approved draft puts the avatar, display name, EXP and Browse events action first, then the streak and activity heatmap. Activity Journal opens by default, with Statistics beside it. The level and streak blocks reserve space for the final progression rules. [Profile design](design/DESIGN-DECISIONS.md#profile). _A returning member can review progress, and a new member has a clear path to Events._

91. **Locked the Events browse layout.** General Events opens first, with My Events for private events, Phase and Date filters, and ongoing events above upcoming ones. Cards show schedule and participation, and lead to details. Create event exposes the configured EXP requirement where it applies. [Events design](design/DESIGN-DECISIONS.md#events). _Members can find an event to join and manage their own from the same page._

92. **Locked the private Calendar layout.** Month is the desktop default and Day is the mobile default, with Month, Week and Day controls available. Add item supports personal entries and eligible joined events, with optional reminders. [Calendar design](design/DESIGN-DECISIONS.md#calendar). _The layout accommodates both personal plans and scheduled events._

93. **Drafted the light desktop and both mobile versions of Sign-in, Profile, Events and Calendar.** Mobile uses a compact navigation menu, stacked Profile sections, a single-column Events list and the Calendar Day view. _The same core actions stay accessible at narrow widths._

94. **Locked Personal Statistics in both themes on desktop and mobile.** The Profile tab has a date-range control, session count, time logged, completion rate and points earned. It shows daily points, cumulative EXP, a general versus personal activity breakdown and a weekday-by-hour heatmap. Mobile uses a two-by-two summary grid and stacked charts. [Personal Statistics design](design/DESIGN-DECISIONS.md#personal-statistics). _The summary cards show how much activity took place, while the charts show how it changed over time._

## Phase 21 · Building and merging the sign-in page

95. **Set up shadcn/ui in the Vite client on `feature/sign-in-page`.** Used the Radix Lyra preset with a neutral base and JavaScript output (`"tsx": false`). Added `components.json`, the shared `cn()` helper, and the `Button` and `Card` components. _The existing Tailwind v4 setup and `@/` alias gave the client a place to put shared UI components._

96. **Fixed lint errors in the generated components.** Removed unused React imports from `button.jsx` and `card.jsx`, and kept `buttonVariants` local to `button.jsx` to satisfy the Fast Refresh rule. Client lint, the production build and `git diff --check` passed at the setup checkpoint. _The generated components now follow the same lint rules as the rest of the client._

97. **Rebuilt `/login` with the approved single-card layout.** Used `Card` and `CardContent` for the wordmark, gold rule, “Welcome aboard” heading and existing Google sign-in action. Added light and dark colors, a 604 by 418 px desktop card and smaller type and spacing on mobile. Checked the card in DevTools after the first pass showed dark text and a wrapped heading, then applied the palette's text color directly to the card and adjusted its width and type. _The card now follows the approved palette, and the desktop heading fits on one line._

98. **Refined the coastline and widened the Google button.** Added shorter shoreline segments and small islands around the edges, then moved the SVG into `SignInCoastline.jsx` so `LoginPage.jsx` stays focused on the form. Set the Google button to `large` with a 240 px minimum width. Google can show a personalized account label when it recognizes the browser session. _The coastline stays faint around the card, and the button fits within the mobile layout._

99. **Merged the sign-in redesign into `main` through pull request #2.** Committed the client changes as `feat(client): redesign the sign-in page` (`1e1f4d7`), pushed `feature/sign-in-page`, and synced local `main` after merge commit `c26a1ce`. _The shared shadcn setup and approved sign-in layout are now available for the signed-in pages._

## Phase 22 · Building the default Profile page

100. **Replaced the temporary home screen with Profile on `feature/profile-page`.** Kept `/` inside `ProtectedRoute` and used the existing auth context for the member's display name, Google avatar, EXP and sign-out action. Added an initials fallback, light and dark colors, and responsive shadcn cards. Events, Calendar, Leaderboard, Friends and Browse events are displayed as disabled controls until their routes exist. _Profile became the landing page after sign-in through the existing redirect._

101. **Connected the Activity Journal to `v_session_facts`.** Added `GET /api/v1/profile/journal` for the ten most recent ended sessions, with the event title, Dhaka date, status, time and points. The route uses the signed-in member's ID. Verified the empty response while signed in and the `401` while signed out, then wired up loading, retry, empty and session-row states. _The journal opens by default and can show real history as sessions are recorded._

102. **Connected the calendar heatmap and streak summary.** The heatmap counts ended sessions across the latest 365 Dhaka days. The streak endpoint reads the stored current count, longest count and last qualifying date, with zero counts for a member without a streak row. Moved the heatmap's clock read into the React Query fetch after ESLint flagged `Date.now()` during render. Verified the empty heatmap and zero streak in the browser. _The overview can display recorded activity while the session flow owns streak updates._

## Phase 23 · Adding Personal Statistics and merging Profile

103. **Added the Statistics tab beside Activity Journal.** Used Radix Tabs from the existing client dependencies and kept the journal selected by default. Added 30- and 90-day ranges for sessions, time logged, completion rate and points earned. Completion rate uses completed sessions divided by all ended sessions and displays a dash when there are none. _The range control gives all the summary cards the same date window._

104. **Built the Statistics charts and breakdowns on the same endpoint.** Added one row per Dhaka day for Points by day and the running total of EXP earned in the selected range. Added general versus personal session counts and a weekday-by-hour heatmap based on session start time. The daily charts include a table of exact values, and the Statistics panels have empty states. _The date selector updates the summary, charts and breakdowns together._

105. **Merged Profile and Personal Statistics through pull request #3.** Ran the client lint and production build checks, and verified the empty-account views and Statistics range responses during development. The default view (`08f54f3`) and Statistics (`2cefcab`) landed on `main` in merge commit `4b155fc`. Synced local `main` and deleted the local and remote sign-in and Profile feature branches. _Both Profile views ship together, with populated activity states still to verify using recorded sessions._

## Phase 24 · Session timer and Journal integration

> This phase describes the early branch handoff. In the merged schema, migration 005 adds TimerPreset and the nullable Session preset link. The Journal reads the current preset name, and deletion physically removes the run. See [the schema guide](design/database/SCHEMA.md).

The entries below summarize Sudip’s `Session.md` handoff for `feature/session-timer` at commit `6c4232b`. The handoff reports 14 new and seven edited files. These entries describe that branch revision. In the 11 December snapshot, migration 005 creates the preset table and adds the optional preset reference to Session. The Journal displays the event title, and deleting an eligible ended session removes its database row.

106. **Added timer presets and stored session details.** Migration `005_sudip_timer.sql` added the `TimerPreset` table and, in Sudip’s handoff, the fields `preset_id`, `session_name`, `break_minutes`, and `deleted_at` on `Session`. Members can keep up to three named timers, with work lasting at least one minute and breaks no longer than the work period. _Copying the name and break duration when a session starts preserves those details after a preset is edited._

107. **Configured the shared Pomodoro event and timer limit.** The seed set `session.max_planned_minutes` to 240 minutes. It creates the shared event once an administrator exists. The timer uses the existing event phase view and participant records. _Every work session needs an event, and the timer can share the event and membership data used elsewhere in the app._

108. **Built server-side rules for starting and finishing sessions.** The service uses database transactions and distinguishes full completion from ending early. The server caps the recorded end at the planned time and rounds the partial completion ratio down. A timer request can close a session that remained marked active after the planned end. _A stale browser tab should not leave a member unable to start another session or add time beyond the planned work period._

109. **Centralized completion in one service operation.** Both manual completion and automatic expiry go through `finishSession`. Sudip identified this as where scoring would be added. _The different ways a session finishes can use the same award logic once progression is connected._

110. **Exposed the timer and session operations through the API.** The authenticated routes under `/api/v1/timer` and `/api/v1/sessions` load timer state, manage presets, and start, end, or remove eligible sessions. The controller validates inputs, and the preset repository locks changes when enforcing the three-preset limit. _Validation gives the client predictable errors, and the database lock protects the limit when requests arrive together._

111. **Built the protected timer page.** The `/timer` page displays a countdown, preset forms, work and break controls, and a summary of the last session. It sends the finish request when the countdown reaches zero and shows the countdown in the browser tab. The navigation gained a Pomodoro link. _Members can set up and use their timers from one screen._

112. **Connected timer records to the Activity Journal.** The Journal prefers the copied session name when present and omits sessions marked deleted. The handoff describes removal of the latest eligible past session while preserving score history. _The Journal can show the member’s own timer label and respect session removal._

113. **Recorded what was done locally.** Sudip reported promoting a local account to admin, creating the Pomodoro event, and applying the migration changes by hand in that local database. The handoff distinguishes those actions from the files in the branch. _Local database changes do not travel with the commit, so another checkout needs its own setup._

## Phase 25 · Planning the Session tab

114. **Agreed to broaden the Pomodoro tab into a Session tab.** The first pass covers the navigation label and page layout around Sudip's timer and session controls. _The page can serve as the place for session operations while the team discusses how different modes should work._

115. **Deferred session types for discussion with Sudip.** The proposal is to record Pomodoro and Deep Work as distinct session types and let each event choose which types it supports. The current timer starts sessions under the shared Pomodoro event, and preset names and durations do not define a session type. Review the event rules, session start API and treatment of existing records with Sudip before changing the schema or session flow. _The proposal affects the session logging contract that Sudip built._

## Phase 26 · Building Events and connecting it to Calendar

By this phase the Calendar page was already available. The original build log records its Month, Week, and Day views, personal entries, linked events, and in-app reminders, but gives no separate date or merge identifier for its implementation.

116. **Opened the Events page on `feature/events-page`.** Added protected `/events`, enabled Events in the signed-in nav and Browse events on Profile, and reused the Calendar page width and colors. Built the General Events and My Events tabs, Phase and Date filters, and responsive cards with Dhaka schedules and a Joined label. _Members can browse general events and find their private events from the same page._

117. **Connected the list and detail pages to `v_event_list`.** Added authenticated `GET /api/v1/events` and `GET /api/v1/events/:eventId`, using the same visibility rule for both. Fixed a MySQL collation error by casting the phase comparisons to binary in the filter and sort. Applied the existing seed with a local admin and verified that Pomodoro appeared as an ongoing event. _A direct link uses the same privacy rules as the browse list._

118. **Added event details and membership actions.** The detail page shows the schedule, organizer, rules and scoring options. Pomodoro explains that the work duration is chosen in the timer. Join and Leave update the existing participant row, and the client refreshes the Events and Calendar queries after a membership change. _Calendar can use the same membership record to decide which scheduled events a member can link._

119. **Built Create event around the existing permissions and presets.** Added creation options for the form, enforced the configured EXP threshold for members, and limited general-event creation to admins. The create transaction saves a general event with its config or a personal event with its preset choices and creator membership. Confirmed that the Study Sprint test request returned `201`. _The server sets point values from the configured presets and saves the required rows together._

120. **Added creator controls for editing and removing events.** The edit form reuses the creation fields and prefills the current values. A started personal event still accepts title and objective edits, with its schedule and presets locked. Removal deletes events without sessions and archives events with session history. The shared Pomodoro event is protected because the timer uses its event ID. Fixed a detail-page error by keeping `difficultyKey` in the personal-event response. _The management flow preserves session history and the timer's shared event._

121. **Completed the Calendar round trip with a scheduled general event.** Joined an event, linked it in Calendar, and used View event on the linked entry to reopen its detail page. Confirmed that a schedule change updated the existing entry and that leaving the event hid it from Calendar. _The Calendar entry follows the event's schedule and membership._

122. **Passed the final checks and merged Events into `main`.** Completed client lint, the production build, server syntax checks and the Git whitespace check, then merged the `feature/events-page` pull request. _Events and its Calendar integration are available on `main`._

## 13 December 2026 · Friends, Leaderboard and Journal

PR #8 brought Nabil’s social features and Journal filters into the project. Sudip’s handoff supplies the merge date. This milestone keeps the original entry numbers on either side intact.

- **Friends.** Members can send a request by email, accept or decline it, cancel it, and remove friends. Sending a request back accepts the pending one. A unique unordered pair prevents duplicate relationships.
- **Leaderboard.** The API sums eligible, unrevoked scores and applies SQL `RANK()` before filtering to the member and accepted friends. It exposes current, all-time and archived standings. An administrator can save the final standings, close the season and open its successor in one transaction. A populated rollover still needs verification.
- **Activity Journal.** Members can filter completed and early-ended sessions and load ten more at a time up to 200. Entry 145 later adds timer names and entry 154 moves points to the Profile total.

## 15–16 December 2026 · Sudip’s timer, plan and progression work

## Phase 27 · Getting the latest project running

123. **Pulled the latest `main`.** Six commits arrived, including the Sessions tab, reorganized documentation, and the Leaderboard, Friends and Journal filter work. _The new work needed to start from the team’s current code._

124. **Brought the local app up.** Installed packages, started MySQL and Adminer, and confirmed that migrations 001–005 and the seed were applied. Lint, the production build, the API health check and the client all responded. _A working baseline makes later problems easier to trace._

125. **Prepared the local administrator and timer event.** After the first Google sign-in, promoted the local account to admin and reran the seed, which created the shared Pomodoro event. _Timers stay disabled until that event exists, and it needs an admin as its creator._

## Phase 28 · Reps and breaks for timers

Commit `ed86f46`, with migration `006_session_reps.sql`.

126. **Kept one default timer and added ready-made ones.** Every member starts with a single 60-minute timer with no break. **Add timer** offers Short Work (25 min work, 5 min break, 3 reps, 1 h 30 in total) and Marathon (1 h 45 work, 15 min break, 3 reps, 6 h in total), or a custom timer, up to three timers. Every value can be edited, with 1–10 reps and a break no longer than the work time. _Members get a simple start and can still build the routine they want._

127. **Saved every rep as its own session.** Migration 006 added `reps` to `TimerPreset`, and `rep_number`, `rep_total` and `run_ended_at` to `Session`. The rep numbers are fixed when a round starts. _Finished rounds still count if a member stops partway, and later edits to a timer never change past sessions. Each rep therefore counts as one session in the Journal and Statistics._

128. **Started the next rep automatically, but only while the member is there.** The next round starts after the break if the page is open. If the page was closed or the computer slept for more than two minutes past the break, it waits for the member to press Start. _Nobody is credited for work done while they are away._

129. **Limited members to one timer at a time, including breaks.** The server refuses a second session while one is running or on a break, and the page locks the other timers. Members can skip a break or stop the remaining reps through `POST /api/v1/sessions/:sessionId/stop`. _The database already allowed only one active session; the new rule also covers the time between rounds._

130. **Closed a race between two open tabs.** Starting a session now locks the member’s row first. Four simultaneous requests for the next rep produced one session and three clean refusals. _Without the lock, two tabs could both see “nothing running” and collide._

131. **Added the first server tests.** Seven tests in `server/src/tests/sessionRules.test.js` cover the default timer, break and rep limits, and the state of a run. Run them with `node --test server/src/tests/`. _They use Node’s built-in runner, so no dependency was added._

## Phase 29 · Turning events into study plans

Commit `9f20334`, with migration `007_planned_events.sql`.

132. **Separated Pomodoro from events.** Pomodoro is a way of working, while an event is something a member plans for, such as studying three hours before a quiz. The shared Pomodoro event stays in the database as the home of plain “Just focus” sessions, but no longer appears in event lists, details or joining. _Every session needs an event row, so keeping it avoids rewriting the shared views, while members never see it._

133. **Gave personal events a goal and a deadline.** Migration 007 added `goal_minutes` to `Event`. The form asks for a title, objective, start, deadline and goal in hours. All of these stay editable after work begins. _A member may need to extend a deadline or raise a goal midway._

134. **Showed progress and overtime.** My Events and the event page show the time worked against the goal, the number of sessions, and any overtime past the goal in a second color. Progress is calculated from sessions and never stored. Sessions ended early count for the time worked, and breaks do not count. _The total stays correct when a session is added or deleted, in one sitting or several._

135. **Connected timers to events.** A member chooses an ongoing event, or Just focus, on the Sessions page. Later reps stay on the same event. After the deadline, the member must extend it to start a new round. A running round may finish. General events cannot be used with the timer yet. _Planned work and timed work now meet in one place._

136. **Opened planning to every member.** `events.min_exp_to_create` changed from 50 to 0 in the migration and the seed. _A new member with no EXP could not otherwise plan a first quiz. Raising the setting restores the limit._

137. **Removed duration and difficulty presets from personal events.** The timer now decides session length, so the form no longer asks for them, and the invariant view no longer requires a duration. The `ScoreCategory` table and its settings remain. _Those choices existed to set points, which nothing used yet. This changed the earlier event design. The team still needs to confirm the policy._

138. **Updated the pages that mention event types.** My Events opens first. Statistics groups sessions under Just focus, My events and General events. _Pomodoro sessions would otherwise have appeared as general events._

## Phase 30 · Simplifying the Sessions page

Commits `7737b62` and `715b16a`.

139. **Reduced the event picker to names.** Removed the question above it and the progress text inside it. _Progress already appears on the Events pages._

140. **Removed the large page title.** A hidden heading remains for screen readers. _The navigation already shows the current page._

## Phase 31 · Separate timers for every event

Commit `c9d0991`, with migration `008_event_timers.sql`.

141. **Linked each timer to an event.** Migration 008 added `event_id` to `TimerPreset`, where empty means Just focus. Each event starts with one 60-minute timer and can hold up to three. Existing timers stayed under Just focus. _A quiz and a lab report can need different routines, and editing one no longer affects the other._

142. **Took a session’s event from its timer.** The client no longer sends an event when starting a session. _A session cannot be logged to the wrong event by mistake._

143. **Kept the running timer in view.** While a session or break is running, the page stays on that event and locks the picker, even if the deadline passes. Otherwise it opens on the event last worked on. _A running timer should never be hidden behind another event._

144. **Prevented duplicate default timers.** Creating an event’s first timer now rereads the latest rows under a lock. Five simultaneous first visits created one timer. _A transaction can otherwise keep reading an older snapshot and miss a timer another tab just created._

## Phase 32 · Event and session names in the Journal

Commit `1f6934a`.

145. **Showed both names on each Journal row.** The event name, or Just focus, appears first, followed by the timer’s name and the result. A session whose timer was deleted shows “Session”. _Members can see both what they worked on and how. The Journal is Nabil’s feature, so this change should be shared with Nabil._

## Phase 33 · Verification and merge

146. **Tested against throwaway databases.** The API flows ran in temporary MySQL containers, with event and timer tests starting from a restored copy of the local database. They covered limits, reps, overtime, deadlines, removal, and privacy between members. A headless browser went through the main pages. Session times were shifted in the database instead of waiting out full-length sessions. _Real data was never at risk, and the restores also proved the backups work._

147. **Checked a fresh installation.** Migrations 001–007 and the seed ran cleanly on an empty database. Migration 008 was tested as an upgrade of an existing one. _New and existing checkouts follow different paths through the migrations._

148. **Merged the work into one branch.** Planned events were developed on `feature/planned-events`, so the reps version stayed available as a fallback, then fast-forwarded into `feature/session-reps` at `1f6934a`. Lint, the build and the seven rule tests passed. `score-and-exp` starts from the same commit. _Scoring can begin without disturbing the finished session work._

## Phase 34 · Session scoring and pause

Commit `04419bc` on `score-and-exp`, with migration `009_session_scores.sql`.

149. **Scored one point per second of work.** A completed session earns all of it. If a session with several parts is not completed, each finished part earns 2/3 and a cancelled part earns 1/3 of the time worked. Breaks and pauses earn nothing, and thirds round down. Events follow the same rules. _Members are rewarded for finishing, and cancelling honestly still earns something. This replaces the draft scoring curve, so the `scoring.k` setting is no longer used._

150. **Added pause and resume.** A session can stay paused for any length of time, and its end moves back by the same amount. A part paused for more than 20 minutes in total earns nothing, even if it is finished later. The other parts are scored as usual. _The app can measure an explicit pause. Someone who walks away without pausing still gets the full score._

151. **Scored a session once, when it is over.** Migration 009 added `run_id`, which links the parts of one session. Scores are saved when the last part ends, when the member cancels or stops, or when they start another timer or edit or delete the one in use. A session left waiting between parts stays unscored until then. _The share each part earns depends on how the whole session ended._

152. **Prevented double scoring.** Every timer and session change locks the member’s row first, and a unique key allows one score per part. Eight simultaneous requests to end a session saved one score. _Taking locks in one order also keeps two tabs from blocking each other._

153. **Kept scores when a session is deleted.** Members can now delete a scored session, which removes all its parts. The score record stays, with an empty session reference (`ON DELETE SET NULL`). _This replaces the rule in the earlier log that a scored session cannot be deleted._

154. **Showed members only their total score.** The Profile shows one total in place of EXP. Points were removed from the Journal and Statistics, and neither per-session scores nor pause lengths are sent to the browser. EXP stays at 0 until the conversion is decided. _Scoring stays in the background, and the total can be switched to EXP in one component. The Journal is Nabil’s feature and Statistics is Kishan’s, so both need to know._

155. **Counted every session on the leaderboard.** Scores from personal events and Just focus sessions count, as well as general events. Sessions from before migration 009 stay unscored. _The leaderboard should rank everyone by score. This changes the earlier rule that only general events count and needs Nabil’s agreement._

156. **Tested the scoring rules.** Ten new unit tests cover scoring and pauses. The API flow was run against a temporary database, including events, deletion and simultaneous requests, and a headless browser checked pausing, the Profile and the Journal. A demo with one-minute timers then ran in real time and gave the expected total of 230 points. Only its 21-minute pause was simulated. _The demo can be repeated in about five minutes for an instructor._

## Phase 35 · Daily streaks

Commit `755e707` on `feature/streaks`, with migration `010_streaks.sql`.

157. **Counted a day after 15 minutes of work.** Sessions from events and Just focus add up, and cancelled work counts. Each part counts as soon as it ends, and parts paused for more than 20 minutes do not count. The minimum is stored in `Config` as `streak.min_minutes_per_day`. _Starting and cancelling a timer should not keep a streak alive. This replaces the draft rule of one session at least 80% complete._

158. **Used calendar days instead of a 24-hour limit.** A session counts for the day it started. _With a 24-hour limit, working Monday morning and Tuesday evening would lose the streak, and the deadline would keep moving earlier._

159. **Followed each member’s time zone.** The browser sends its time zone, which is saved on `User`. The streak, heatmap and Statistics now use that day, including daylight saving. Calendar and events still use Dhaka time. _A member abroad should not lose a day at midnight in Dhaka. Existing Dhaka dates did not change._

160. **Forgave one missed day a week.** The weekly overtime save works automatically as a free pass. It covers a single missed day, never two in a row, and does not add to the count. It renews every Monday, and the database stores which day it covered. _A missed Sunday then uses that week’s pass, even when the member returns on Monday._

161. **Checked the streak when it is viewed.** The stored streak is compared with today’s date each time the Profile opens. The card shows how many minutes are needed and how long is left, “Done for today”, or that the free pass is in use. Opening the Profile also closes a timer that ran out while the app was closed. _No nightly job is needed, and the score and streak are up to date._

162. **Kept streaks separate from deletion and score.** Deleting a session does not lower a streak, and streaks do not change the score. Days before this feature do not count. _The draft streak multipliers remain in `Config` for a later decision._

163. **Tested the streak rules.** Twelve new unit tests cover missed days, the weekly pass, time zones and daylight saving, for 29 server tests in total. The API flow, four distant time zones and the streak card in a headless browser were checked in a temporary database, and the scoring flow was run again. Migrations 001–010 and the seed ran cleanly on an empty database, and 009 and 010 were also tested as upgrades. Days were simulated by moving dates, so a real midnight has not been tested. _Streak mistakes only show up days later, so the dates had to be controlled._

## Phase 36 · Merging and cleaning up

164. **Merged everything through pull request #9.** The eight commits on `feature/streaks` reached `main` on 16 December (`a97cdf4`), together with Kishan’s documentation update. The finished local branches `feature/session-reps`, `feature/planned-events` and `score-and-exp` were then deleted. _Their commits are all in `main`, so one branch history is easier to follow._

165. **Local cleanup only.** On the local branch `chore/remove-unused-code`, deleted the old `HomePage.jsx`, which no route used, with its line in `docs/PROJECT.md`. Removed the `scoring.k` setting from the seed and corrected a leaderboard comment. Databases seeded earlier keep an unused `scoring.k` row. _Code that nothing uses makes the project harder to understand._

## Phase 37 · Streak bonus

166. **Made the streak raise the score.** On `feature/streak-bonus`, each run's points are multiplied by 1 + 0.2 for each streak day before today: ×1 on the first day, up to ×2 from the sixth. `scoreRules.js` gained `streakMultiplier()` and `withStreakBonus()`, which work in tenths so floating point cannot lose a point. `streakRules.js` gained `bonusDays()`, which leaves today out, and `scoreFinishedRun()` reads it through `streakBonusDays()` in the same transaction. The Profile streak card shows the bonus, and the Statistics chart now shows cumulative score instead of EXP, which stays out of the lab version. Four new unit tests bring the server to 33. _The spec asks for a streak bonus, and a linear rule is easy to explain._

167. **Replaced the score chart with numbers.** Statistics now shows **Score earned** for the selected 30 or 90 days and **Score today** beside sessions, time and completion rate. Both come from two extra sums in the summary query, one of them conditional on today's local date. The cumulative chart, its history query and its styles were removed. Both figures matched sums taken straight from `ScoreRecord`. _A single total is easier to read than a line, and today's figure shows the streak bonus at work._

## Phase 38 · Manual breaks

168. **Stopped breaks and rounds from starting by themselves.** On `small-fixes`, migration 011 adds `Session.break_ends_at` to the round a break follows. `NULL` means the break was not started, a future time means it is running, and a past time means it is over or skipped. `runStateOf()` measures the break from that column, and the final round no longer has a break. `POST /sessions/:id/break` and `/skip-break` set it through `breakEndFor()`, which keeps a stored end when repeated. The Sessions page shows **Work done** with Start break, Skip break and Stop here, and the two-minute auto-start of the next round was removed. Six run-state tests replace the two auto-break tests, for 37 server tests. The repository, rules and check constraint were also run against MySQL in a rolled-back transaction. _The member decides when to rest and when to work again, and the server stays the timer's authority._

## Status on 16 December

Sudip records the PR #9 merge at `a97cdf4`. The reviewed source includes migrations 001–010, the 29 rule tests, Friends, Leaderboard, study plans, repeated sessions, pauses, scoring and streaks. It still contains the unused `HomePage.jsx`, the seed value for `scoring.k` and the earlier general-event comment in the leaderboard repository. Entry 165 does not establish a merge of those changes.

At that point EXP, levels, score corrections and event scoring policy remained open. The [project checklist](PROJECT.md#remaining-work) tracks the decisions.

## Integration through M5

**26–28 December 2026** · The following entries describe the work verified against the integrated source. [Verification](PROJECT.md#verification-record) distinguishes offline results from the remaining live checks.

170. **M1 · Event access.** Kishan’s Events now validates personal goals, restricts participant lists and shows each member their own progress. Migration 012 separates member totals from timer eligibility so a roster never exposes someone else’s work.

171. **M2 · Joined event timers.** Extended Sudip’s session flow to joined general events so members can use their own presets under the existing pause, streak and reward rules. The deadline scan settles unfinished work. Migration 013 preserves history after Journal deletion and identifies open runs for event controls.

172. **M3 · Calendar.** Kishan’s Calendar uses the saved time zone, previews private conflicts and shows dismissible reminders. Migration 014 resolves linked schedules at read time. A personal plan marks its deadline so its entire planning window does not occupy the calendar.

173. **M4 · Profile and Statistics.** Added four ranges, event shares and activity breakdowns. Nabil’s Journal shows the round and local start so repeated work is identifiable. The profile counts accepted friends and reuses global rank before the list limit so it agrees with standings.

174. **M5 · Interface.** Aligned light and dark screens, navigation, controls and responsive layouts. Session state, invitations and ranking rules retain their existing service behavior.

175. **M7 · Documentation.** Updated the feature guides, schema, API, setup and data records against the integrated M5 source. M6 remains on hold. Logged session blocks in Calendar are committed for Beta. The faculty report is a separate deliverable.

## After the course

**1 January 2027** · The coursework has been submitted. Sudip and Kishan continue The Argonauts as an independent project.

176. **Corrected elapsed time.** Migration 015 calculates work time in seconds from the start, end and paused time instead of rebuilding it from the rounded completion ratio. The server sends the same value to the Timer page. _The ratio keeps four decimals, so 60 seconds of a three-hour plan came back as 59._

177. **Closed old repeated rounds.** Rounds saved before migration 009 have no run identifier. They no longer count as open event runs, and the timer treats them as finished. _Old history should not look like an active timer._

178. **Packaged the beta.** Docker Compose runs the built client and API in one container, applies the migrations, and keeps a separate MySQL database. _Beta accounts stay apart from development data, and the setup can move to another computer._

179. **Opened the beta over HTTPS.** Tailscale Funnel gives testers a public link while the database has no port outside Docker. Google sign-in uses a separate client for the beta. _Testers need only a browser._

## Sources

- Kishan’s original CSE370 project specification, build log and repository documentation through phase 26.
- Sudip Saha’s initial timer handoff at `6c4232b` and his development log for 15–16 December, including the PR #8 and PR #9 notes.
- The route, component, repository, test and migration files present on 16 December. Merge dates and commit identifiers come from the team’s records.
- Integrated 28 December snapshot, migrations 012–014, offline checks and the team’s 26 December import record.
- Session fixes at `2702da7`, merged in PR #12 at `0df56a8`, and the beta setup at `4ec00ac` on `feature/beta-hosting`.
