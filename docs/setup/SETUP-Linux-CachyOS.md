# Argonauts: Developer Setup (Linux, CachyOS / Arch-based)

Gets you from a fresh CachyOS install to a running local copy: MySQL in Docker, the Express API, and the React client. Expect 15-25 minutes.

> Items marked **[ASK]** or in `<angle brackets>` are values only the project owner has. Check `.env.example` and the root `package.json` ("scripts") for exact names if anything below differs.
> **CachyOS ships with fish as the default shell.** Everything below works in fish, bash and zsh. The one fish limitation is that bash heredocs (`<<EOF`) do not work, so edit files with an editor instead.

---

## 1. Prerequisites

You need: **Git**, **Node.js LTS (22 or newer)** with npm, and **Docker** with the Compose plugin.

### 1.1 Update first
```bash
sudo pacman -Syu
```
Avoid installing packages on a system that is not fully updated (Arch does not support partial upgrades).

### 1.2 Git
```bash
sudo pacman -S --needed git
git config --global user.name  "Your Name"
git config --global user.email "you@example.com"
```

### 1.3 Node.js
```bash
sudo pacman -S --needed nodejs-lts-jod npm
node -v    # v22.x
```
`jod` is the Node 22 LTS line. If that package name is not found, or you want to switch versions easily, use fnm instead:
```bash
sudo pacman -S --needed fnm
fnm install 22
fnm use 22
```
(Add fnm's shell hook to your shell config as `fnm env` prints for your shell. For fish, put `fnm env --use-on-cd --shell fish | source` in `~/.config/fish/config.fish`.)

### 1.4 Docker and the Compose plugin
```bash
sudo pacman -S --needed docker docker-compose
sudo systemctl enable --now docker.service
sudo usermod -aG docker $USER
```
`docker-compose` here provides the `docker compose` subcommand. The group change only applies to **new login sessions**, so log out and back in, or reboot. Then check:
```bash
docker --version
docker compose version
docker run --rm hello-world     # should run without sudo
```

---

## 2. Get the code

```bash
git clone <REPO_URL> argonauts      # [ASK] repo URL
cd argonauts
npm install
```

---

## 3. Environment variables

The real `.env` is never committed. Create yours from the template:
```bash
cp .env.example .env
$EDITOR .env
```

| Variable | What to put |
|:--|:--|
| Database host / port / user / password / name | Must match `docker-compose.yml`. The defaults in `.env.example` should work as they are. |
| Session secret | Any long random string: `openssl rand -hex 32` |
| `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID` | Set both to the same Google OAuth web client ID. Ask the project owner for the shared ID. |

Keep `.env` out of git.

---

## 4. Start the database

```bash
docker compose up -d --wait
docker compose ps        # both containers should be "running"
```
This starts **MySQL 8.4** (port 3306) and **Adminer**, a browser UI for the database. Open **http://localhost:8080** (or the port in `docker-compose.yml`) and log in:
- System: **MySQL**
- Server: `db`
- Username `argo`, Password `argopass`, Database `argonauts` (from `.env`)

---

## 5. Create the schema and seed data

Migrations are numbered `.sql` files in `db/migrations/`, run in order by `db/run-migrations.js`. Each runs once and is recorded in `schema_migrations`.
```bash
npm run db:migrate
npm run db:seed
```
If those scripts do not exist: `node db/run-migrations.js`. In Adminer, confirm the tables exist (`User`, `Event`, `Session`, `ScoreRecord`, ...) and that `EventType`, `Season` and `Config` have rows.

**Team rules:** never edit a migration after it is shared (add a new numbered file). After every `git pull`, run migrate again.

---

## 6. Run the app

Two terminals, both in the repo root.

**Terminal 1: API server**
```bash
npm run dev:server
```
Check **http://localhost:4000/api/v1/health** (port from `.env`). You should get an OK response.

**Terminal 2: React client**
```bash
npm run dev:client
```
Open the URL it prints (normally **http://localhost:5173**).

---

## 7. Google Sign-In and the shared Pomodoro event

Add `http://localhost:5173` to the authorized JavaScript origins for the Google OAuth web client. If the OAuth app is in Testing, ask the project owner to add your Google account as a test user.

On a fresh database, sign in once to create your local account. Open Adminer, find that account in the `User` table, and set its `role` to `admin`. Then rerun the seed from the repository root so it can create the shared Pomodoro event.

```bash
npm run db:seed
```


---

## 8. Daily workflow

```bash
git checkout main && git pull
npm install                 # only if package.json changed
npm run db:migrate             # only if new files in db/migrations
docker compose up -d --wait # if the stack was stopped
git checkout -b feature/<short-name>
```
Before pushing, run `npm run lint -w client` and `npm run build -w client`.

The Docker service starts at boot because of `enable --now`. The containers themselves only restart if `docker-compose.yml` sets a restart policy, so run `docker compose up -d` after a reboot.

---

## 9. Resetting the database

Wipes all data and rebuilds from scratch. Do this once before any PR that touches `db/`:
```bash
docker compose down -v      # -v deletes the data volume
docker compose up -d --wait
npm run db:migrate
npm run db:seed
```

After the reset, repeat [the sign-in and administrator setup](#7-google-sign-in-and-the-shared-pomodoro-event) to restore the shared Pomodoro event.


---

## 10. Troubleshooting

| Problem | Fix |
|:--|:--|
| `permission denied ... /var/run/docker.sock` | You are not in the `docker` group yet. Run `groups` to check, then log out and back in. Avoid running everything with `sudo`. |
| `Cannot connect to the Docker daemon` | `sudo systemctl enable --now docker.service`, then `systemctl status docker`. |
| `docker compose` is an unknown command | Install the plugin: `sudo pacman -S docker-compose`. |
| `ECONNREFUSED 127.0.0.1:3306` | The MySQL container is not running. `docker compose up -d`, then `docker compose ps`. |
| Port 3306 already in use | Another MySQL or MariaDB is running locally. Check with `sudo ss -ltnp \| grep 3306`, stop it (`sudo systemctl stop mysqld` or `mariadb`), or change the host port in `docker-compose.yml` and `.env`. |
| `bash: ... <<EOF` or heredoc errors in fish | Fish has no heredocs. Use an editor (`$EDITOR file`) or `printf` to create files. |
| Migration fails with a syntax error after the first statement | The migration runner needs `multipleStatements: true` on its MySQL connection. Tell the team. |
| Logged in, but logged out on refresh | Cookie or CORS issue between ports 5173 and 4000. Check `credentials: 'include'` on the client and the Vite `/api` proxy or CORS settings. |
| `node: command not found` after using fnm | The fnm shell hook is missing from your shell config, or you need a new terminal. |
| `pacman` key or mirror errors | Refresh the mirrors (CachyOS includes `cachyos-rate-mirrors`) and run `sudo pacman -Syu` again. |

---

## Quick reference

| Thing | Where |
|:--|:--|
| App (client) | http://localhost:5173 |
| API health check | http://localhost:4000/api/v1/health |
| Adminer (DB UI) | http://localhost:8080 |
| MySQL | localhost:3306 |
| Migrations / seed | `db/migrations/`, `db/seed.sql` |
| Config template | `.env.example` |
