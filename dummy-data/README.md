# Local demonstration database

The normal and demo environments run the same application through M5. The demo keeps its own MySQL 8.4 data in `demo_data` on `127.0.0.1:3307`. Commands below run from the repository root with dependencies installed and the normal [environment configuration](../docs/setup/SETUP-Shared-Steps.md#fresh-installation) in place.

## Resume an existing demo

Stop the normal API with Ctrl+C. Both databases can stay online. Leave the root `.env` unchanged.

```sh
docker compose -p argonauts-demo --env-file .env -f dummy-data/compose.yaml up -d --wait
node dummy-data/demo.mjs setup
node dummy-data/demo.mjs status
node dummy-data/demo.mjs serve
```

Setup runs pending migrations against `argonauts_demo`. The importer expects 14 migration records ending in `014_calendar_deadlines.sql`. Status reads the `demo.argonauts.v1` marker from Config. If there is no marker, pause and confirm which volume is mounted. Serve requires a recorded import.

Run `npm run dev:client` in another terminal if needed. Open [localhost:5173](http://localhost:5173) in a separate browser profile and sign in with the mapped identity. An unmapped Google sign-in can create an empty additional account. See the [walkthrough](RESUME.md).

## Understand the counts

| Source | What it measures |
| --- | --- |
| `node dummy-data/preview.mjs` | Fixed simulation at 13:12 in Dhaka on 26 December 2026. The [reference plan](PLAN.md) has 25 members and 2,006 sessions across 90 days. |
| `node dummy-data/demo.mjs status` | Saved reference instant and original counts. The team reported 2,009 sessions on the 26 December load. A first load defaults to the current instant. |
| [Read-only SQL checks](../docs/setup/SETUP-Shared-Steps.md#database-readiness) | Current rows in the selected database. Sign-ins, new work and journal deletions can change these counts. |

Pass the ISO value of `importedAt` as the argument to `node dummy-data/preview.mjs` to simulate the original import date. The live UI uses the current clock. Rolling ranges move and the browser can synchronize a different saved time zone.

## First import into an empty demo only

Skip this section for an existing import. Preserve both volumes. Do not run a separate demo seed. The importer inserts users and seasons before running the reference seed.

1. Sign into the normal app once with the intended local administrator. Stop the API and keep the normal database available. Run `node dummy-data/demo.mjs accounts` and verify the ID and role against the local account. The source connection uses a read-only transaction.
2. Run the demo Compose, setup and status commands above. Confirm the target is a new, empty demo with migrations only.
3. The team demo maps only Kishan’s verified local administrator to slot 23. The example assumes source ID 1. Substitute the verified ID in both commands if different. The other 24 slots, including the two teammate stand-ins, use synthetic identities.

```sh
node dummy-data/demo.mjs check --kishan=1
```

Inspect the result before committing. Check validates and rolls back the transaction. MySQL can still advance generated IDs. If the checks pass and the mapping is correct, run the following.

```sh
node dummy-data/demo.mjs load --kishan=1
node dummy-data/demo.mjs status
node dummy-data/demo.mjs serve
```

The tool copies the selected Google subject, email, display name and role into the private volume. Cookies, tokens and normal activity stay out of the fixture. Keep the volume, exports and `.env` private. The import signature binds the roster, reference time, accounts and seed. A matching repeat adds no rows. A conflicting import is rejected. Do not reload to refresh dates.

## Return to normal

Stop the demo API with Ctrl+C. Start the [normal environment](../docs/setup/SETUP-Shared-Steps.md#choose-the-database) and reload the client. To stop only the demo database and retain its history, run the following.

```sh
docker compose -p argonauts-demo --env-file .env -f dummy-data/compose.yaml stop
```

If the deadline scan reports `ECONNREFUSED` on 3306, the API is trying to reach the normal database. For demo work, start the demo container and use `serve`. If setup fails, inspect migration history before retrying because MySQL can commit DDL independently. The offline `node dummy-data/test.mjs` checks use SQLite. A live MySQL rehearsal remains open.
