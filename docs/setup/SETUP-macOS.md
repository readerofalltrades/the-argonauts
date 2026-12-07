# Argonauts: Developer Setup (macOS)

Gets you from a clean Mac to a running local copy of the project: MySQL in Docker, the Express API, and the React client. Expect about 20-30 minutes, mostly downloads.

> Items marked **[ASK]** or in `<angle brackets>` are values only the project owner has. Check `.env.example` and the root `package.json` ("scripts") for the exact names if anything below differs.

---

## 1. Prerequisites

You need: **Homebrew**, **Git**, **Node.js 22 LTS**, and **Docker Desktop**. macOS uses zsh by default, so every command below works as written.

### 1.1 Homebrew
```bash
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
```
On Apple Silicon (M1/M2/M3...), the installer prints two "Next steps" lines that add `brew` to your PATH. Run them, then open a new terminal tab.

### 1.2 Git
```bash
brew install git
git config --global user.name  "Your Name"
git config --global user.email "you@example.com"
```

### 1.3 Node.js 22 (via nvm so versions don't clash)
```bash
brew install nvm
mkdir -p ~/.nvm
echo 'export NVM_DIR="$HOME/.nvm"' >> ~/.zshrc
echo '[ -s "$(brew --prefix)/opt/nvm/nvm.sh" ] && . "$(brew --prefix)/opt/nvm/nvm.sh"' >> ~/.zshrc
source ~/.zshrc
nvm install 22
nvm use 22
node -v   # should print v22.x
```
A newer LTS is fine.

### 1.4 Docker Desktop
```bash
brew install --cask docker
```
Open **Docker** from Applications once and wait until the whale icon says it is running. Then check:
```bash
docker --version
docker compose version   # "compose" must work as a subcommand
```
If you prefer a lighter setup, Colima also works, but Docker Desktop is the simplest path.

---

## 2. Get the code

```bash
git clone <REPO_URL> argonauts      # [ASK] repo URL
cd argonauts
```

Install every package (client, server and shared) in one command from the repo root:
```bash
npm install
```

---

## 3. Environment variables

The real `.env` is never committed to git. Create yours from the template:
```bash
cp .env.example .env
```
Open `.env` and fill in the values. Typical entries:

| Variable | What to put |
|:--|:--|
| Database host / port / user / password / name | Must match `docker-compose.yml`. The defaults in `.env.example` should work as they are. |
| Session secret | Any long random string. Generate one with `openssl rand -hex 32`. |
| `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID` | Set both to the same Google OAuth web client ID. Ask the project owner for the shared ID. |

Never commit `.env` or paste secrets into the group chat in plain text if you can avoid it.

---

## 4. Start the database

```bash
docker compose up -d --wait
```
This starts **MySQL 8.4** (port 3306) and **Adminer**, a browser UI for inspecting the database. First run downloads the images. Check:
```bash
docker compose ps        # both containers should be "running"
```
Open Adminer at **http://localhost:8080** (or the port in `docker-compose.yml`) and log in with the values from your `.env`:
- System: **MySQL**
- Server: `db`
- Username `argo`, Password `argopass`, Database `argonauts` (from `.env`)

---

## 5. Create the schema and seed data

Migrations are numbered `.sql` files in `db/migrations/`, run in order by `db/run-migrations.js`. Each file runs once and is recorded in the `schema_migrations` table.

```bash
npm run db:migrate
npm run db:seed
```
If those scripts do not exist, run the files directly:
```bash
node db/run-migrations.js
```
Then in Adminer, confirm the tables exist (`User`, `Event`, `Session`, `ScoreRecord`, ...) and that `EventType`, `Season` and `Config` have rows.

**Rules for the team:**
- Do **not** edit a migration after it has been shared. Add a new numbered file instead.
- After `git pull`, always run the migrate command again to pick up new files.

---

## 6. Run the app

Two terminals, both from the repo root.

**Terminal 1: API server**
```bash
npm run dev:server
```
Check it is up and can reach MySQL: open **http://localhost:4000/api/v1/health** (port from `.env`). You should see an OK response.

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
docker compose up -d --wait # if Docker was stopped
```
Then branch, code, and open a pull request:
```bash
git checkout -b feature/<short-name>
```
Run the client checks before pushing.
```bash
npm run lint -w client
npm run build -w client
```

---

## 9. Resetting the database

Wipes all data and rebuilds from scratch. Do this when migrations change or your data gets messy:
```bash
docker compose down -v      # -v deletes the data volume
docker compose up -d --wait
npm run db:migrate
npm run db:seed
```
Do this once before opening a PR that touches `db/`, to prove the migrations work on a clean database.

After the reset, repeat [the sign-in and administrator setup](#7-google-sign-in-and-the-shared-pomodoro-event) to restore the shared Pomodoro event.


---

## 10. Troubleshooting

| Problem | Fix |
|:--|:--|
| `docker: command not found` or `Cannot connect to the Docker daemon` | Open the Docker app and wait until it says running. |
| `docker compose` is an unknown command | Update Docker Desktop, or `brew install docker-compose`. |
| `ECONNREFUSED 127.0.0.1:3306` | The MySQL container is not running. Run `docker compose up -d` and check `docker compose ps`. |
| `port is already allocated` on 3306 | A local MySQL is using the port. Run `brew services stop mysql`, or change the host port in `docker-compose.yml` and `.env`. |
| Migration fails with a syntax error after the first statement | The migration runner needs `multipleStatements: true` on its MySQL connection. Tell the team. |
| Logged in, but logged out on refresh | Cookie or CORS problem between ports 5173 and 4000. Check that the client sends `credentials: 'include'` and the Vite `/api` proxy or CORS settings are in place. |
| Google sign-in origin error | `http://localhost:5173` is not an authorised origin. **[ASK]** the owner. |
| `node: command not found` in a new terminal | Run `source ~/.zshrc`, then `nvm use 22`. |
| Apple Silicon image warnings | MySQL 8.4 has native ARM images. If you see platform warnings, update Docker Desktop. |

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
