# The Argonauts

The Argonauts is a CSE370 study planner. Members set private goals, join study events, record focused rounds and review their own activity. Friends can compare seasonal ranks without sharing journals or calendars.

**Alpha · 28 December 2026 · M1–M5 integrated · MySQL migrations 001–014**

## Start the application

For a new installation, follow [shared setup](docs/setup/SETUP-Shared-Steps.md#fresh-installation) for dependencies, Google sign-in, migrations, seed and the first administrator. For an existing installation, [upgrade each database separately](docs/setup/SETUP-Shared-Steps.md#upgrade-an-existing-checkout). Both use the same React client and Express API.

From the repository root, choose one of these paths for an **already configured** checkout.

### Normal accounts and activity

```sh
docker compose up -d --wait db
npm run db:migrate
npm run dev:server
```

### Existing populated demo

```sh
docker compose -p argonauts-demo --env-file .env -f dummy-data/compose.yaml up -d --wait
node dummy-data/demo.mjs setup
node dummy-data/demo.mjs serve
```

In another terminal run `npm run dev:client`. Check [API health](http://localhost:4000/api/v1/health) and open [The Argonauts](http://localhost:5173).

Both MySQL containers can run together. The normal API targets `argonauts` on 3306 by default. The demo launcher selects `argonauts_demo` on 3307. Stop the current API before switching because both use port 4000. Reload the browser after switching. Keep the existing volumes and account mappings. See the [demo guide](dummy-data/README.md) before any new import.

## Project guides

| Question | Read |
| --- | --- |
| What shipped and who built it? | [Nine features, ownership and code map](docs/PROJECT.md) · [Verification](docs/PROJECT.md#verification-record) |
| How do timers, scores, membership and reminders work? | [Design decisions](docs/design/DESIGN-DECISIONS.md) · [Client screens](docs/CLIENT.md) |
| What does the backend expose? | [HTTP API](docs/API.md) · [Schema and ER diagram](docs/design/database/SCHEMA.md) |
| How do I reproduce the dataset? | [Demo operation](dummy-data/README.md) · [Reference dataset](dummy-data/PLAN.md) |
| What changed during integration? | [Development log](docs/DEVELOPMENT-LOG.md) · [Documentation index](docs/README.md) |

M6 refactoring is on hold. The documentation describes the integrated M5 source. The faculty report is a separate deliverable.
