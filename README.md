# The Argonauts

The Argonauts is a project to help people turn their study and other self-reported work into a consistent habit. Members use session timers e.g. Pomodoro timers to log work, schedule personal activities, join events, and review their progress on a private profile.

## Alpha status

| Feature | Status |
| --- | --- |
| Google sign-in and Profile | Sign in, view recent sessions in the Activity Journal, and explore personal statistics and activity heatmaps. |
| Events and Calendar | Browse and join general events, manage personal events, and link eligible joined events to a private calendar. Event management is the project’s create, read, update, and delete demonstration. |
| Pomodoro and session logging | Create named timer presets, record work, and end a session early or let it finish automatically. |
| Progression and social features | Score and EXP awards, streak updates, seasonal rankings, and the friends-only leaderboard are still in development. |

## Tech stack

- **Frontend** · React, Vite, Tailwind CSS, shadcn/ui, and TanStack Query
- **Backend** · Node.js, Express, and Google Identity Services for sign-in
- **Database** · MySQL 8.4 with parameterized SQL and numbered migrations
- **Local services** · Docker Compose and Adminer

## Run locally

Use Node.js 22 or newer, npm, Docker with the Compose plugin, and a Google OAuth web client ID. Run the commands from the root of the source checkout.

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env`. Set both `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID` to the same web client ID. Keep the database settings aligned with `docker-compose.yml` and generate a local `SESSION_SECRET` with the command below.

   ```bash
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

3. Add `http://localhost:5173` to the web client’s authorized JavaScript origins. If the OAuth app is in Testing, use an account allowed by its test-user settings.
4. Start the database and load the schema and seed data.

   ```bash
   docker compose up -d --wait
   npm run db:migrate
   npm run db:seed
   ```

5. Run `npm run dev:server` and `npm run dev:client` in separate terminals. Open the [web app](http://localhost:5173). The API listens on port 4000 by default.

On a fresh database, sign in with the account you want to use as the first administrator. In local Adminer, set that account’s role to `admin` in the `User` table, then rerun `npm run db:seed` to create the shared Pomodoro event.

Run `npm run lint -w client` for client lint checks and `npm run build -w client` for the production client build.

## Repository layout

| Directory | Purpose |
| --- | --- |
| `client/` | React screens, shared interface components, and browser-side API calls |
| `server/` | Express routes, sign-in and session logic, and database queries |
| `db/` | SQL migrations, seed data, and the migration runner |
| `shared/` | Workspace reserved for code shared by the client and server |
| `e2e/` | Directory reserved for browser tests |

## Documentation

- [Project guide](docs/PROJECT.md)
- [Development log](docs/DEVELOPMENT-LOG.md)
- [Design decisions and mockups](docs/design/DESIGN-DECISIONS.md)
- Setup guides for [CachyOS](docs/setup/SETUP-Linux-CachyOS.md), [macOS](docs/setup/SETUP-macOS.md), and [Windows](docs/setup/SETUP-Windows.md)
