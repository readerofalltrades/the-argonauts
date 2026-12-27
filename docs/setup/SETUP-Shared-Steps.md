# How to run project locally

[Project](../PROJECT.md) · [Schema](../design/database/SCHEMA.md)

- Run commands from the **repository root**. 
- Use Git, npm, Node.js 22.13+ on the 22 line or a compatible newer LTS such as 24, Docker with Compose, and the project’s Google OAuth web client ID. 
- Install tools using the [CachyOS](SETUP-Linux-CachyOS.md), [macOS](SETUP-macOS.md) or [Windows](SETUP-Windows.md) guide.

## Choose the database

Both MySQL containers can run together. They use the same application code and separate volumes. Each needs migrations through 014. Use one API on port 4000 at a time. Stop the current API with Ctrl+C before switching. Keep the Vite client on port 5173, reload and sign in again. Separate browser profiles help isolate cookies.

| Existing environment | Database and host port | Compose volume | API |
| --- | --- | --- | --- |
| Normal | `argonauts` on `localhost:3306` by default | `dbdata` | `npm run dev:server` |
| Demo | `argonauts_demo` on `127.0.0.1:3307` | `demo_data` | `node dummy-data/demo.mjs serve` |

For an existing normal database, run the following after installing dependencies. For a new one, start with [fresh installation](#fresh-installation).

```sh
docker compose up -d --wait db
npm run db:migrate
npm run dev:server
```

For an already imported demo, run the following instead. Keep the root `.env` pointed at normal. The demo process overrides the database settings internally.

```sh
docker compose -p argonauts-demo --env-file .env -f dummy-data/compose.yaml up -d --wait
node dummy-data/demo.mjs setup
node dummy-data/demo.mjs status
node dummy-data/demo.mjs serve
```

Setup applies pending migrations. Neither environment needs a fresh seed or import for a routine upgrade. If status has no import record, inspect the [demo guide](../../dummy-data/README.md) before loading anything.

## Upgrade an existing checkout

- Keep your existing `.env` and MySQL volume. 
- Back up any data you need before a schema upgrade. 
- Start Docker first. 
- If you have local edits, commit or stash them before switching branches.

```sh
git status --short --branch
git switch main
git pull --ff-only origin main
npm install
docker compose up -d --wait
npm run db:migrate
```

If Git reports diverged histories, inspect the commits before continuing. If you already pulled, start at the dependency and database steps. 

The runner skips recorded files. A database at 005 receives 006–014. **No volume reset is needed.** Existing timers stay in Just focus, old sessions remain unscored and personal planning opens at zero EXP.

Check [database readiness](#database-readiness), then [start the app](#start-the-app). If a required seed record is missing, follow the seed steps below. A normal upgrade does not require signing up again.

## Fresh installation

1. Clone the team repository using its Git URL and enter the directory containing `package.json` and `docker-compose.yml`. Run `npm install` once for the workspaces.
2. Create the root `.env` from `.env.example`. Use `cp .env.example .env` on Linux or macOS, or `Copy-Item .env.example .env` in PowerShell. Keep this file local.
3. Fill in the variables below. The migration runner also loads the server configuration, so complete this step before migrating.

| Setting | Local value |
| --- | --- |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Match the template and Compose service. The host app connects to localhost on 3306. Adminer connects to server `db` inside Compose. |
| `SESSION_SECRET` | Replace the sample with a unique random value. Generate it with the command below. |
| `GOOGLE_CLIENT_ID`, `VITE_GOOGLE_CLIENT_ID` | Same Google web client ID. Register `http://localhost:5173` as an authorized JavaScript origin. Use an allowed test account if the app is in testing. |
| `PORT` | 4000 by default. If changed, update the client proxy target too. |

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

4. Start MySQL 8.4 and Adminer, run all migrations and load the reference data.

```sh
docker compose up -d --wait
docker compose ps
npm run db:migrate
npm run db:seed
```

The first seed supplies event types, an active season and configuration. Creating the shared Pomodoro event requires an admin, so a new database needs a second seed after first sign-in.

## Start the app

Use two terminals in the repository root.

| Terminal | Command | Check |
| --- | --- | --- |
| API | `npm run dev:server` | [Health](http://localhost:4000/api/v1/health) returns `{"status":"ok","db":true}`. |
| Client | `npm run dev:client` | Open [localhost:5173](http://localhost:5173) and sign in. |

### First local administrator

On a fresh **local development database**, sign in with the intended administrator’s Google account. Open [Adminer](http://localhost:8080), select MySQL, enter server `db` and the database credentials from Compose. Find that account in `User` and change its role to `admin`. Save the row and run the following command from the repository root.

```sh
npm run db:seed
```

Reload the app. The second seed creates the hidden shared event and saves its ID under `pomodoro.event_id`. Members see **Just focus** in Sessions. The event stays hidden from normal event browsing.

## Database readiness

Use Adminer for normal or a MySQL client connected to the selected database. Verify the database name first. The migration list should show 001 through 014 once each. Expect one active season, an ID for the shared event after admin setup and no violation rows.

```sql
SELECT DATABASE() AS selected_database;
SELECT COUNT(*) AS members FROM `User`;
SELECT COUNT(*) AS rounds FROM `Session`;
SELECT filename FROM schema_migrations ORDER BY filename;
SELECT season_id, name FROM Season WHERE status = 'active';
SELECT config_key, config_value FROM Config
WHERE config_key IN ('pomodoro.event_id', 'events.min_exp_to_create',
                     'session.max_planned_minutes', 'streak.min_minutes_per_day',
                     'streak.overtime_saves_per_week');
SELECT * FROM v_event_invariant_violations;
SELECT CONVERT_TZ('2026-12-16 00:00:00', '+00:00', 'Asia/Dhaka') AS dhaka_time;
```

The time conversion should return 06:00 on the same date. A null result indicates missing named-zone support. The server rejects unknown zones, and the reporting view falls back to UTC+6.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Migration fails on a required variable | Check the root `.env`, especially `SESSION_SECRET` and `GOOGLE_CLIENT_ID`. |
| Deadline scan refused on `::1:3306` or `127.0.0.1:3306` | The API is trying the normal port. A healthy demo on 3307 cannot answer there. Start the normal database or switch to the demo API above. |
| Connection refused | Confirm Docker is running and the database is healthy with `docker compose ps`. Check the host port and `docker compose logs db`. |
| Missing columns such as `time_zone` or `run_id` | Confirm the server and migration runner target the same database. Run `npm run db:migrate` for normal or `node dummy-data/demo.mjs setup` for demo and inspect recorded filenames. |
| Migration partly applied | Inspect the first error, schema and migration history before retrying. MySQL DDL can persist after an error. Preserve the data and coordinate a repair. Add a new numbered migration for changes to a shared schema. |
| Google login or reload fails | Use localhost consistently. Check the authorized origin, both IDs, test account, API health and the Vite proxy. Restart both processes after changing environment values. |
| Just focus unavailable | Confirm an admin exists, rerun the seed, and verify that the configured event exists and is ongoing. |
| An event is missing from Sessions | Check for an ongoing personal plan or a joined, ongoing general event with a deadline. Organizers also need to join. A running round or break pins its own event. |
| New screens missing | Run the Vite development client or rebuild with `npm run build -w client`. An older `client/dist` can predate the source. |

To stop local services while retaining MySQL data, use `docker compose stop`. Removing the Compose volume erases local history. Use a separate disposable database for a clean-install rehearsal.
