# The Argonauts on CachyOS and Arch Linux

[Fresh installation](SETUP-Shared-Steps.md#fresh-installation) · [Existing checkout](SETUP-Shared-Steps.md#upgrade-an-existing-checkout) · [Troubleshooting](SETUP-Shared-Steps.md#troubleshooting)

For an existing demo, follow [Choose the database](SETUP-Shared-Steps.md#choose-the-database). The normal commands below use the root environment.

## Install the tools

Install Git, Node.js, npm and the Docker Compose plugin. These examples work in Bash and fish.

```sh
sudo pacman -Syu
sudo pacman -S --needed git nodejs npm docker docker-compose
sudo systemctl enable --now docker.service
```

Use the Docker access method configured on your machine. If your account belongs to the Docker group and cannot reach the socket, sign out and back in after the group change. A running service alone does not start the project containers.

If you use fnm, select a compatible LTS release with `fnm install 24` and `fnm use 24`. For fish, the shell hook is `fnm env --use-on-cd --shell fish | source`. If port 3306 is busy, check `ss -ltnp` for an existing service and align the host port in Compose and the root `.env`.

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
- **Existing checkout.** Follow the [upgrade steps](SETUP-Shared-Steps.md#upgrade-an-existing-checkout). After pulling, start Docker and run the commands below. The migration runner skips applied files and brings an older schema through 015.

```sh
docker compose up -d --wait
npm run db:migrate
```

Use `npm run dev:server` and `npm run dev:client` in separate terminals. Check [API health](http://localhost:4000/api/v1/health), then sign in at [localhost:5173](http://localhost:5173). [Adminer](http://localhost:8080) connects to server `db`.
