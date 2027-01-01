# Host a beta for testers

[Documentation](../README.md) · [Shared setup](SETUP-Shared-Steps.md)

One device runs the app and its MySQL database in Docker. A tunnel gives testers a public HTTPS link. The beta has its own database, so development data stays separate.

Testers use a built copy of the code. Edits reach them only after an [update](#update-the-beta).

## Prepare the device

Install Docker with Compose and get the code. Create `.env.beta` in the repository root. Git ignores this file. Never commit it or send it in a public chat.

| Setting | Value |
| --- | --- |
| `SESSION_SECRET`, `DB_PASSWORD`, `DB_ROOT_PASSWORD` | Three different random values. Do not reuse the ones in `.env`. |
| `GOOGLE_CLIENT_ID` | The Google web client ID |
| `BETA_PORT` | Optional. The local port, 4100 by default. |

Generate each random value with:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Choose the database passwords before the first start. MySQL saves them then, and changing the file later does not change them.

The commands below use two shortcuts. Paste them once in each new Bash terminal, in the repository root.

```sh
beta() { docker compose -f docker-compose.beta.yml --env-file .env.beta "$@"; }
betasql() { beta exec -T db sh -c 'exec mysql -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE"'; }
```

## Start for the first time

1. Start everything and load the reference data. Migrations run by themselves.

```sh
beta up -d --build --wait
betasql < db/seed.sql
```

2. Add `http://localhost:4100` to the authorized JavaScript origins of the Google client. Open that address in a private window and sign in. Browsers share cookies between localhost ports, so a normal window would sign you out of the development app.
3. Make yourself the administrator, with your own email, and run the seed again. It creates the shared event behind **Just focus**.

```sh
echo "UPDATE User SET role = 'admin' WHERE email = 'you@gmail.com';" | betasql
betasql < db/seed.sql
```

## Open it to testers

Only the app has a port, and only this device can reach it. MySQL has none. The tunnel is the single way in.

1. Install [Tailscale](https://tailscale.com/download) and sign in. Pick a device name without personal details, because it becomes part of a public address.
2. Run `tailscale funnel --bg 4100` and approve Funnel when asked. `tailscale funnel status` shows the link.
3. Add the `https://….ts.net` address to the same Google origins. If the Google app is in testing mode, add each tester's email there too.
4. Sign in from a phone on mobile data before inviting anyone.

`tailscale funnel reset` closes the public link. The app keeps running on this device.

Tell testers that their name, email and activity are stored on this device. Turn off automatic sleep while they use it.

## Update the beta

Make a [backup](#back-up-and-restore) first, then rebuild. The site is offline for a moment. Running timers and logins survive.

```sh
beta up -d --build --wait
```

Ask testers to reload the page. Change the database only through a new migration file.

| Task | Command |
| --- | --- |
| See what is running | `beta ps` |
| Read the app's messages | `beta logs --tail 50 app` |
| Stop, keeping all data | `beta stop` |
| Start again | `beta up -d --wait` |

**Never run `beta down -v`.** It deletes the testers' database.

## Back up and restore

Backups contain personal data. Keep them outside the repository.

```sh
mkdir -p ~/argonauts-beta-backups
beta exec -T db sh -c 'mysqldump --single-transaction --no-tablespaces -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE" | sed "s|; \*/;;\$| */;;|"' > ~/argonauts-beta-backups/$(date +%F-%H%M).sql
tail -1 ~/argonauts-beta-backups/*.sql
```

Each file must end with `Dump completed`. Keep the `sed` part. MySQL stores the trigger from migration 013 with an extra semicolon, and without `sed` the backup stops with a syntax error when restored.

Restore only into a new, empty beta database:

```sh
beta up -d --wait db
betasql < ~/argonauts-beta-backups/FILE.sql
beta up -d --build --wait
```

## Move to another device

1. On the old device, run `tailscale funnel reset` and `beta stop app`, then make a backup. Testers can no longer add data that the backup would miss.
2. Copy the backup and `.env.beta` privately to the new device. Get the same version of the code.
3. Restore there, then [open it to testers](#open-it-to-testers). The address normally changes with the device name, so update the Google origins and send the new link.
4. Keep the old database until the new device has worked for a few days.
