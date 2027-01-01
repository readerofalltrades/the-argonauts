# The Argonauts on Windows 10 and 11

[Fresh installation](SETUP-Shared-Steps.md#fresh-installation) · [Existing checkout](SETUP-Shared-Steps.md#upgrade-an-existing-checkout) · [Troubleshooting](SETUP-Shared-Steps.md#troubleshooting)

For an existing demo, follow [Choose the database](SETUP-Shared-Steps.md#choose-the-database). The normal commands below use the root environment.

## Install the tools

Use PowerShell. If Docker Desktop needs WSL 2, run `wsl --install` in an administrator terminal and restart when prompted. In a normal terminal install any missing tools.

```powershell
winget install --id Git.Git -e
winget install --id OpenJS.NodeJS.LTS -e
winget install --id Docker.DockerDesktop -e
```

Open Docker Desktop, enable its WSL 2 engine and wait for it to start. Reopen PowerShell to pick up the installed tools. If PowerShell blocks `npm.ps1`, use `npm.cmd` in place of `npm` for the commands in this guide. The repository’s npm seed script handles SQL input redirection. Run it from the root with `npm.cmd run db:seed`.

Keep the checkout in a local directory outside synchronized folders. Use `Copy-Item .env.example .env` for a fresh environment file. If the database port is occupied, inspect `Get-NetTCPConnection -LocalPort 3306` and align the Compose host port with `.env`.

## Check the environment

```powershell
git --version
node --version
npm --version
docker compose version
docker info
```

Use a compatible LTS release such as Node 24. For Node 22, use at least 22.13. The project uses npm workspaces. Run npm commands in the directory containing the root lockfile.

## Start or update the project

- **New checkout.** Follow the [shared installation steps](SETUP-Shared-Steps.md#fresh-installation) for the root environment file, OAuth origin, migrations and first seed. After signing in, complete [local administrator setup](SETUP-Shared-Steps.md#first-local-administrator) and seed again to enable Just focus.
- **Existing checkout.** Follow the [upgrade steps](SETUP-Shared-Steps.md#upgrade-an-existing-checkout). After pulling, start Docker and run the commands below. The migration runner skips applied files and brings an older schema through 015.

```powershell
docker compose up -d --wait
npm run db:migrate
```

Use `npm run dev:server` and `npm run dev:client` in separate terminals. Check [API health](http://localhost:4000/api/v1/health), then sign in at [localhost:5173](http://localhost:5173). [Adminer](http://localhost:8080) connects to server `db`.
