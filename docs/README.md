# The Argonauts

**Alpha 0.0 · 16 December 2026**

The Argonauts helps students turn a study plan into a daily habit. Set a goal and deadline, start a timer, review the work in a private journal and compare seasonal scores with friends.

## Start here

| I want to… | Guide |
| --- | --- |
| Understand the nine features and who owns them | [Project guide and file inventory](PROJECT.md) |
| Install or update the app | [Shared setup](setup/SETUP-Shared-Steps.md) · [CachyOS](setup/SETUP-Linux-CachyOS.md) · [macOS](setup/SETUP-macOS.md) · [Windows](setup/SETUP-Windows.md) |
| Check a screen, a rule or a data flow | [Web client](CLIENT.md) · [HTTP API](API.md) · [Design decisions](design/DESIGN-DECISIONS.md) |
| Review the database | [ER diagram, entities, migrations and views](design/database/SCHEMA.md) |
| Trace a change | [Development log](DEVELOPMENT-LOG.md) · [Original interface drafts](design/mockups/ARGONAUTS-MASTER-DOCUMENTATION.md) |

## Current Alpha

| Area | Available |
| --- | --- |
| Profile | Google sign-in, total score, streaks, local activity heatmap, filtered Journal and 30/90-day Statistics |
| Events and Calendar | Private goals and deadlines, progress and overtime, general event membership, live schedule links and in-app reminders |
| Sessions | Just focus and per-plan timers with repetitions, breaks, pauses, early finish and points |
| Friends and rankings | Requests, current and all-time ranks, friends filtering, archived results and admin season rollover |

**Still open.** New awards grant points and zero EXP. Levels and score correction remain pending. Personal plans currently count toward global rankings. General events can be joined and scheduled, but their displayed scoring tiers are not connected to timers. See [remaining work](PROJECT.md#remaining-work).

## Run locally

The client uses React and Vite. The Express API stores application and login data in MySQL 8.4. Docker Compose runs MySQL and Adminer. Use a compatible Node.js LTS such as 24 and run npm commands from the repository root.

**First installation.** Follow the [fresh installation guide](setup/SETUP-Shared-Steps.md#fresh-installation) for the environment file, Google origin, migrations, seed and first administrator. Seed again after the first local admin exists to enable Just focus.

**After pulling into a configured checkout**, start Docker, then run the following from the repository root.

```sh
npm install
docker compose up -d --wait
npm run db:migrate
```

Run `npm run dev:server` and `npm run dev:client` in separate terminals. Check [API health](http://localhost:4000/api/v1/health) and open [the app](http://localhost:5173). The current schema ends at migration 010.
