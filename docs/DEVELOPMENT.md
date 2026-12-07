# Development

How to run Allot from a checkout. The rules, commands and gates are in [`AGENTS.md`](../AGENTS.md); the throwaway
test server and the staging script are in [`scripts/test-server/README.md`](../scripts/test-server/README.md).

## The dev stack (Docker, the default)

```bash
cp docker/.env.example docker/.env.dev           # test values (BETTER_AUTH_SECRET, ALLOT_MASTER_KEY, passwords)
docker compose -f docker/compose.dev.yaml build  # the node + pnpm image, once (and when the Dockerfile changes)
bash scripts/test-server/stage.sh [<commit>]     # build that commit (default origin/master) and serve it on :15173
docker compose -f docker/compose.dev.yaml exec api pnpm db:admin   # the admin account (ADMIN_EMAIL / ADMIN_PASSWORD)
```

- Services: `web` (the built front end through `vite preview`, the only published port, 15173), `api` (the built
  server with `node`), `db` (PostgreSQL 16), `dex` (a test OIDC provider; its users are in `docker/dex/config.yaml`).
  `/api` and `/dex` are proxied by Vite, so there is no cookie or CORS setup.
- The stack serves a **built snapshot of one commit**, never the working tree: `stage.sh` archives the commit,
  builds it in the dev image, backs up the database and recreates `api` and `web`. Editing the checkout changes
  nothing on :15173 until the next `stage.sh`.
- `BETTER_AUTH_URL` is the machine's LAN address (`http://<IP>:15173`), not `localhost`: Dex's issuer is that address
  plus `/dex`, and the api container must reach it too.
- Migrations are applied when the api starts. `pnpm db:seed [file]` upserts a data file by id and creates the login
  account (`--replace-admin <old email>` moves everything to a new admin email); `pnpm db:admin` creates the account
  only.

## On the host

`pnpm dev` runs Vite alone (`/api` goes to `localhost:3000`); `pnpm dev:api` runs the API alone and needs
`DATABASE_URL` and the other env values in the environment.

## Tests

E2E and `tests/api/*` create and delete account data: run them only against a server whose database holds no real
data. `scripts/test-server/` brings such a server up (`up.sh`, `down.sh`) and runs the checks that write to the
database directly in a disposable PostgreSQL (`disposable.sh`); `pnpm e2e` takes `BASE`, `ADMIN_EMAIL` and
`ADMIN_PASSWORD`. E2E uses the system Chrome (`channel: 'chrome'`); sign-in is limited to 5 attempts a minute.
