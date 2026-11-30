# Argonauts: Developer Setup (Windows 10/11)

Gets you from a clean Windows machine to a running local copy: MySQL in Docker, the Express API, and the React client. Expect 30-40 minutes, mostly downloads and one reboot.

> Items marked **[ASK]** or in `<angle brackets>` are values only the project owner has. Check `.env.example` and the root `package.json` ("scripts") for exact names if anything below differs.
> Use **PowerShell** (Windows Terminal) for all commands. Use a normal window unless a step says "as Administrator".

---

## 1. Prerequisites

You need: **WSL2** (for Docker), **Docker Desktop**, **Git**, and **Node.js LTS (22 or newer)**. `winget` is built into Windows 10/11 and installs all of them.

### 1.1 WSL2 (as Administrator)
```powershell
wsl --install
```
Reboot when it asks. Docker Desktop uses WSL2 as its engine, and virtualization must be enabled in BIOS (usually on by default).

### 1.2 Git
```powershell
winget install --id Git.Git -e
git config --global user.name  "Your Name"
git config --global user.email "you@example.com"
git config --global core.autocrlf input
```
`core.autocrlf input` stops Windows line endings from sneaking into the repo's `.sql` and config files.

### 1.3 Node.js
```powershell
winget install --id OpenJS.NodeJS.LTS -e
```
**Close and reopen PowerShell**, then check:
```powershell
node -v    # v22 or newer
npm -v
```

### 1.4 Docker Desktop
```powershell
winget install --id Docker.DockerDesktop -e
```
Open **Docker Desktop** once, accept the terms, and wait until it says running. Make sure **Settings > General > Use the WSL 2 based engine** is on. Then check:
```powershell
docker --version
docker compose version
```

### 1.5 Allow npm scripts in PowerShell
If you later see "running scripts is disabled on this system":
```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

---

## 2. Get the code

Clone into a normal folder, such as `C:\dev`, not OneDrive or Desktop (OneDrive sync slows `node_modules` badly).
```powershell
mkdir C:\dev; cd C:\dev
git clone <REPO_URL> argonauts      # [ASK] repo URL
cd argonauts
npm install
```

---

## 3. Environment variables

The real `.env` is never committed. Create yours from the template:
```powershell
Copy-Item .env.example .env
notepad .env
```

| Variable | What to put |
|:--|:--|
| Database host / port / user / password / name | Must match `docker-compose.yml`. The defaults in `.env.example` should work as they are. |
| Session secret | Any long random string. Generate one: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| Google client ID | **[ASK]** the project owner. It is the same shared OAuth client ID for everyone. |

Save `.env` as plain UTF-8 and keep it out of git.

---

## 4. Start the database

```powershell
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
```powershell
npm run db:migrate
npm run db:seed           # loads db/seed.sql (event types, first season, config)
```
If those scripts do not exist: `node db/run-migrations.js`. In Adminer, confirm the tables exist (`User`, `Event`, `Session`, `ScoreRecord`, ...) and that `EventType`, `Season` and `Config` have rows.

**Team rules:** never edit a migration after it is shared (add a new numbered file). After every `git pull`, run migrate again.

---

## 6. Run the app

Two PowerShell tabs, both in the repo root.

**Tab 1: API server**
```powershell
npm run dev:server
```
Check **http://localhost:4000/api/v1/health** (port from `.env`). You should get an OK response.

**Tab 2: React client**
```powershell
npm run dev:client
```
Open the URL it prints (normally **http://localhost:5173**). If the root has a combined `npm run dev`, use that instead.

---

## 7. Google Sign-In

Needs the Google client ID in `.env`, and `http://localhost:5173` listed as an authorised JavaScript origin in the Google Cloud OAuth client. **[ASK]** the owner if sign-in shows an origin error.

---

## 8. Daily workflow

```powershell
git checkout main; git pull
npm install                 # only if package.json changed
npm run db:migrate             # only if new files in db/migrations
docker compose up -d --wait # if Docker was stopped
git checkout -b feature/<short-name>
```
Before pushing (names may vary): `npm run lint` and `npm test`.

---

## 9. Resetting the database

Wipes all data and rebuilds from scratch. Do this once before any PR that touches `db/`:
```powershell
docker compose down -v      # -v deletes the data volume
docker compose up -d --wait
npm run db:migrate
npm run db:seed
```

---

## 10. Troubleshooting

| Problem | Fix |
|:--|:--|
| Docker says WSL 2 is not installed or virtualization is disabled | Run `wsl --install` as Administrator, reboot, and enable virtualization (Intel VT-x / AMD-V / SVM) in BIOS. |
| `docker: error during connect` / daemon not running | Start Docker Desktop and wait until it reports running. |
| `ECONNREFUSED 127.0.0.1:3306` | The MySQL container is not running. `docker compose up -d`, then `docker compose ps`. |
| Port 3306 already in use | Find it with `netstat -ano \| findstr :3306`. Usually a local MySQL Windows service. Stop it, or change the host port in `docker-compose.yml` and `.env`. |
| `running scripts is disabled on this system` | `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned` |
| `node` or `npm` not recognised | Close and reopen the terminal after installing Node. |
| Migration fails with a syntax error after the first statement | The migration runner needs `multipleStatements: true` on its MySQL connection. Tell the team. |
| Logged in, but logged out on refresh | Cookie or CORS issue between ports 5173 and 4000. Check `credentials: 'include'` on the client and the Vite `/api` proxy or CORS settings. |
| Slow installs or file watching | Make sure the repo is not in OneDrive, and exclude the folder from Windows Defender real-time scanning if it is very slow. |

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
