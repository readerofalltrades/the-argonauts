# The Argonauts on macOS

[Fresh installation](SETUP-Shared-Steps.md#fresh-installation) · [Existing checkout](SETUP-Shared-Steps.md#upgrade-an-existing-checkout) · [Troubleshooting](SETUP-Shared-Steps.md#troubleshooting)

For an existing demo, follow [Choose the database](SETUP-Shared-Steps.md#choose-the-database). The normal commands below use the root environment.

## Install the tools

Use Terminal and a working Homebrew installation. Install only the tools you need.

```sh
brew install git node@24
brew install --cask docker
```

If Node is outside your PATH, follow the shell instructions from `brew info node@24` and reopen Terminal. If you already use nvm, `nvm install 24` followed by `nvm use 24` also works. Start Docker Desktop from Applications and wait for its engine to be ready.

On Apple Silicon, check the Homebrew shell setup if `brew` is missing in new terminals. If the database port is occupied, check `lsof -iTCP:3306 -sTCP:LISTEN` and align the Compose host port and the root `.env`.

## Check the environment

```sh
git --version
node --version
npm --version
docker compose version
docker info
```

Use a compatible LTS release such as Node 24. For Node 22, use at least 22.13. The project uses npm workspaces. Run npm commands in the directory containing the root lockfile.

## Start or update the project

- **New checkout.** Follow the [shared installation steps](SETUP-Shared-Steps.md#fresh-installation) for the root environment file, OAuth origin, migrations and first seed. After signing in, complete [local administrator setup](SETUP-Shared-Steps.md#first-local-administrator) and seed again to enable Just focus.
- **Existing checkout.** Follow the [upgrade steps](SETUP-Shared-Steps.md#upgrade-an-existing-checkout). After pulling, start Docker and run the commands below. The migration runner skips applied files and brings an older schema through 014.

```sh
docker compose up -d --wait
npm run db:migrate
```

Use `npm run dev:server` and `npm run dev:client` in separate terminals. Check [API health](http://localhost:4000/api/v1/health), then sign in at [localhost:5173](http://localhost:5173). [Adminer](http://localhost:8080) connects to server `db`.
