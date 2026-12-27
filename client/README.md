# The Argonauts web client

Use the [shared setup guide](../docs/setup/SETUP-Shared-Steps.md) to configure the root environment, Google origin and API. Start one API on port 4000. From the repository root run `npm run dev:client` and open [localhost:5173](http://localhost:5173). Vite forwards `/api` to the selected backend.

[Screen and component guide](../docs/CLIENT.md) · [HTTP API](../docs/API.md) · [Design decisions](../docs/design/DESIGN-DECISIONS.md)

Run `npm run lint -w client` and `npm run build -w client` from the root for client checks. Rebuild `client/dist` from the current source before previewing a production bundle. Generated assets and dependency caches can predate the integrated changes.
