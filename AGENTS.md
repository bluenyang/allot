# AGENTS.md

<!-- reins:reset done -->

<!-- reins:tidy done -->

<!-- reins:mode-changed done -->
<!-- reins:onboarding done -->

## Project

Allot — a self-hosted web app for personal money management: splitting the monthly salary across accounts, tracking subscriptions and payments, and scheduling plan changes. Vue front end, Hono API, PostgreSQL, Better Auth. It is open source and holds personal financial data: security and privacy come before features.

- Versions and their scope: `docs/ROADMAP.md`. How a version's work is done: its spec under `.agents/spec/`. What a release changed: `CHANGELOG.md`. The design system: `DESIGN.md`. None of that is repeated here.
- A pnpm workspace of three packages: `packages/core` (`@allot/core`: the pure calculation and the types the app and the server share), `apps/web` (`@allot/web`: Vue) and `apps/api` (`@allot/api`: Hono, the database, Better Auth, MCP). `apps/* → @allot/core`, never the reverse; `apps/web` and `apps/api` never import each other. oxlint `no-restricted-imports` keeps core free of Vue, Node built-ins, the database and the apps.
- Login and access features are Better Auth plugins on `apps/api/src/auth.ts`.
- The user's real data lives only in `.loctx/scripts/seed-data.ts` (local) and the database; there is no data file in `apps/` or `packages/`.

## Stack and commands

- Vue 3.5 + Vite 8 + TypeScript 6 + Tailwind CSS 4 (styles only through its classes; CSS files by kind in `apps/web/src/styles/`: `tailwind.css`, `tokens.css`, `fonts.css`, `base.css`) · Hono 4 on Node · Drizzle ORM + postgres.js · PostgreSQL 16 · Better Auth 1.7 · zod 4 · Playwright. Node 26 in Docker, ≥ 24 on the host.
- Package manager: **pnpm** only (`packageManager` in `package.json`, `pnpm-lock.yaml`). Never npm or yarn; no `package-lock.json`.
- Dependencies are pinned to exact versions (`pnpm add -E`; in a package `pnpm add -E --filter @allot/<web|api|core> <name>`; a tool for the whole workspace goes in the root `devDependencies`). The lockfile changes in the same commit as `package.json`; `pnpm install --frozen-lockfile` must pass.
- Build scripts run only for packages set to `true` under `allowBuilds` in `pnpm-workspace.yaml`; add a package there only when it needs one.
- pnpm's `minimumReleaseAge` rejects versions published less than a day ago: pick the newest version that passes, never add `minimumReleaseAgeExclude` entries.

| Command | What |
|---|---|
| `pnpm install` | install; also runs `lefthook install` on a host checkout (`prepare`) |
| `pnpm format:check` / `pnpm format` | oxfmt check (gate) / write the format (`.oxfmtrc.json`) |
| `pnpm lint` | oxlint with `.oxlintrc.json` + `scripts/check-lines.mjs` — gate |
| `pnpm typecheck` | every package's `typecheck` (core, api, web with `vue-tsc`) + `tsc -p tsconfig.json` for the root tests — gate |
| `pnpm build` | `vite build` in `apps/web` → `apps/web/dist/` — gate |
| `pnpm test:validity` | checks `tests/validity.yaml` against the tests and the files it names — gate |
| `pnpm test:unit` | unit tests (`tests/unit/*.test.ts`, `packages/core/tests/*.test.ts`), no database — gate |
| `pnpm e2e` | Playwright E2E against a running stack (`BASE`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`) — optional gate, not run by the hooks |
| `node tests/api/crud.mjs create\|verify\|cleanup` | API check (restart the api between create and verify) |
| `pnpm dev` / `pnpm dev:api` | Vite (`apps/web`) / API (`apps/api`) on the host (Docker is the default) |
| `pnpm db:generate` | schema change → new migration in `apps/api/drizzle/` (commit it) |
| `pnpm db:migrate` / `pnpm db:seed [file]` / `pnpm db:admin` | apply migrations / upsert seed data and the login account / the admin account only |
| `pnpm check:migrations` | migration drift check: `db:generate` must report no schema change |
| `pnpm check:logs <files>` | verify evidence logs made by `scripts/check-run.sh` |
| `pnpm review:mark --review <file>` / `--proof <file>` | mark the branch head cleared for merge (see Conventions) |
| `pnpm build:server` | esbuild bundle of the API (core included) → `apps/api/dist-server/` |
| `docker build -t allot:test .` | the production image (root `Dockerfile`, linux/amd64) |
| Actions → **Allot Release** | manual release, run on the user's word: version → tag → gates → `ghcr.io/bluenyang/allot` → draft Release; try `dry_run` first. A version with a hyphen (`0.1.7-rc.3`, `0.1.7-fix.1`) is a prerelease and never moves the `latest` image tag |

Gates (`.agents/harness/gates.yaml`, order: format → lint → typecheck → build → validity → test; e2e optional) run before every commit and push through **lefthook** (`lefthook.yml` → `sh .agents/harness/run-gates.sh pre-commit|pre-push`); each run is kept in `.loctx/reports/gates/<tree>.log`. Gates are check-only; never add a command that rewrites files. Change `gates.yaml` (and the hook wiring) only on the user's instruction, in a dedicated `config(gates): …` commit that touches nothing else.

## The two local servers

Order of a change: work on the branch → test on **:15174** → stage **:15173** so the user can look → release.

- **:15174 — the throwaway test server.** Every E2E, API check and screen check runs here, never on :15173. Container `allot-rc` on the dev compose network, read-only, its own database `allot_rc` (non-superuser role) and a seeded test account; it runs the branch under test built as an image (`docker build -t allot:test .`) or a released image, and may be broken or wiped freely. Take it down when the work is released: `bash scripts/test-server/down.sh` through `scripts/check-run.sh` (logs under `.loctx/reports/test-server/`). One check uses it at a time; a second one waits.
- **:15173 — the staging stack the user uses** (`docker/compose.dev.yaml` with `docker/.env.dev`, gitignored test values), open at `http://<host>:15173` on the LAN. It holds the user's real data, so nothing that writes test data runs against it. It runs a **built snapshot of one commit**, never the working tree: `bash scripts/test-server/stage.sh [<commit>]` (through `scripts/check-run.sh`) from the main checkout archives the commit into `.loctx/staging/<sha>/`, builds it, backs up the database (`.loctx/backup/`) and restarts the api and the web. Editing the main checkout does not change it; never `up --build` it by hand. Stage the work when it is done so the user can check.
- `docker/compose.yaml` is the production example (released image, Traefik) and uses `docker/.env`, the user's real values: never create or read that file, and never start `compose.yaml` locally.
- **A release is done only when** the published image passed its check on :15174, :15173 is staged to the release commit (`stage.sh`), :15174 is down (`down.sh`), and the release's GitHub page is in the state the user asked for (rc: draft prerelease; stable: published). Report it done after all four, each with its log.
  - The published image's check is short: it starts, answers `/healthz`, passes `tests/api/oauth.mjs` and the API checks of what the version changed. The branch's E2E stands for the image's when `git diff --stat <tested head> <release commit>` shows only the version and documents; write that diff in the log. Any other difference: run the changed screens' E2E on the published image too.
  - Known failures: a check that fails only by a known failure counts as passed, and the report says so by name, never plainly "passed". The list is empty; a failure is never added to it without the user's word.
- **Screen checks per rc:** after an rc is staged on :15173, ask the user for that rc's screen check and record the answer for that rc; a check given once for several rcs is recorded as such, never as one per rc.

## Conventions

- Default branch: **`master`** (there is no `main`). Work on `type/topic` branches; never commit to `master` directly.
- Merges go through a **GitHub PR** on origin. There is no CI: the PR body holds the local gate output (typecheck, build, unit tests) and the test summary, and names the reviewed head (the review mark's SHA). The user merges with Rebase and merge: check the PR rebases cleanly before asking. The merge deletes the branch, remote and local (a worktree on it is removed first).
- Commit messages: `<type>: <summary>` (`feat:`, `fix:`, `chore:`, `docs:`, …), English. PR titles and bodies are English too.
- A check whose result a report relies on (the branch's tests, re-runs, the release test server) runs through `scripts/check-run.sh`, which stops at the first failure and keeps each step's rev, command, raw output and exit code; the report gives the log's path (`pnpm check:logs` verifies it when in doubt). A schema change runs `pnpm check:migrations` before its PR. A failed release run's log is saved at once (`gh run view <id> --log-failed`) under `.loctx/reports/<version>/`.
- **Spec change — stop and ask.** A change that makes the app refuse input it accepted before (new validation, a stricter schema, a new error for a case that used to pass) is a spec change, also when it fixes a review finding: stop before the commit and ask the user. The same holds for any limit the spec did not state on a table, field or feature that is new and not released yet (a maximum, a precision, a refused value, a narrowed meaning). Delegated work and review requests carry this rule; a reviewer marks each finding whose fix would refuse new input.
- **Input parity.** Before committing a change that replaces or reshapes an input (a field, a picker, a select, a segment, an editor), compare it with the version before the change (`git show <base>:<file>`): every value the old control accepted and stored is still accepted and stored the same way, and no option, view or editor is gone. Add an E2E that saves such an old value and reads it back. Delegated work carries this step in its brief.
- **Check before saying.** Say what is running, done or blocked only after checking it — the process list, the log, `git log` / `git status` — never from memory or from a report alone; a claim about a tool or hook (what it blocks) is checked in its source or by trying it.
- A delegated brief also carries: one commit per finding or cause; no amend, rebase or force of any commit; the check-before-saying rule for the role's own report — the PM checks a report's claims in the logs before relying on them. The request and the answer are kept as they came under `.loctx/reports/<version>/`; a review record names the model that ran it (`model:`, which `review:mark` needs).
- When the work departs from the plan, leave the plan file as agreed and collect each departure (what, why, its effect) in the completion report and the PR body. A departure that leaves the spec goes to the user first.
- **Simple work: review, no test run on :15174 (the PM's call).** Simple means its effect can be judged from the diff alone: documents and records, copy text, comments, a rename, a small script or test fix. Not simple, whatever the size: input validation or anything that refuses input, data or migrations, auth, routing, money calculations, the release. The review and the gates still run, and the PR body says "tests skipped — simple work: <why>". When in doubt, it is not simple.
- `scripts/guard-review.mjs` (PreToolUse hook in `.claude/settings.json`) allows only `gh pr create --head <branch> [--base|--title|--body-file <v>] [--draft]` and `gh pr merge <number> [--merge|--subject|--body|--body-file <v>|--delete-branch]`, each standing alone (no chaining, `-R`, env prefix or `gh api`). A pull request is opened once the branch is pushed, then reviewed (the `review` skill). `gh pr merge` is refused until the head is cleared: `pnpm review:mark --review <file>` after a review or re-review clears it when `important: 0`; `pnpm review:mark --proof <file>` clears Important fixes proven mechanically without a re-review, unless the commits since the review touch a risk path (`RISK_PATHS` in the script: auth, secrets, migrations, money, release, the guards and harness), which need the changed part reviewed again.
- **Tests carry a validity (`tests/validity.yaml`).** Every test has an entry: its file, exact title, the reason it exists and `valid_while` (`spec`, `file`, `rule`, `until`; all must hold). Before running unit or E2E tests, run `pnpm test:validity`; delete every test it names as invalid, with its entry, in a `test: drop … (validity)` commit, then run the tests. A new test is added with its entry in the same commit; a test with no reason of that kind is not added.
- When a version already in work widens (an added rc, a new item), its row in `docs/ROADMAP.md` is updated on that work's branch.
- Pure calculation goes in `packages/core/src/` (imported as `@allot/core/...`); shared types in `packages/core/src/data/types.ts`; pages in `apps/web/src/pages/`, page logic in `apps/web/src/features/`, shared UI in `apps/web/src/components/ui/`.
- Tests: the calculation's unit tests sit in `packages/core/tests`; unit tests that import the API or the guard scripts are in `tests/unit`; API checks (`tests/api`) and E2E (`tests/e2e`) stay in the root `tests/`.
- Every change goes to the API first; the store takes the server's answer (`apps/web/src/lib/store.ts`). Editors use the kit's `Dialog` with `useEditor` (`apps/web/src/lib/useEditor.ts`).
- API bodies are validated with zod in `apps/api/src/validation.ts`; schema changes go through `pnpm db:generate`, never hand-written SQL. A data move the schema diff cannot express goes in a `drizzle-kit generate --custom` migration.
- **The repository is public** (origin `bluenyang/allot`). Never put the user's real data, account or product names, amounts or personal circumstances in code, copy, docs, commit messages or tests. Their data lives only in `.loctx/` and the database; allocation names are data.

## Red lines

- Do not touch Syncthing files: `.stfolder/`, `.stignore`.
- Secret files (`.env*`, keys, certificates — see `.claude/settings.json` deny rules and `.agents/harness/policy/common-red-lines.yaml`) are never read or edited.
  - One exception, given by the user: `docker/.env.dev`, which the agent creates from `docker/.env.example` with random test values and uses only with `docker/compose.dev.yaml`. It never applies to `docker/.env` or any other env file.
  - A second exception, given by the user: `.loctx/rc/allot-rc.secrets` (mode 600, gitignored with `.loctx/`), which the PM creates with random test values for the release test server — its database password, auth secret, master key and the test account — and uses only to start `allot-rc`. It keeps the test server's database across versions; the test account's password goes to the user in the chat. It never applies to `docker/.env` or any other env file.
  - A command that loads an env file reads it: `docker compose` with an `env_file:` (`up`, `run`, and `config` without `--no-env-resolution`), `source`/`.`, `dotenv`, `direnv`, `cat`/`grep` on it. Locally only `docker/compose.dev.yaml` runs; compose files are checked with `--env-file docker/.env.example config --no-env-resolution`; output that could hold env values is never written to a file before it is checked. `scripts/guard-env.mjs` is the PreToolUse hook that enforces this (on, in `.claude/settings.json`).

<!-- reins:begin delegation v=0.4.0 -->
## Delegation

If `.loctx/delegation.local.md` exists, that table wins: open it before anything else and use it instead of this one (your personal settings; `reins config --local` writes it).

Mode: **multi** — you are the PM — the model in this conversation. Hand a role its work with the list of files and decisions it needs; every report comes back to you, and a role never calls another model itself. Roles not listed are yours.

| role | model | how to call |
|---|---|---|

Routine review takes one reviewer; `pl/discussion` and `advisor/committee` (every listed model, without seeing each other) are for large decisions, incidents and unresolved disagreements.
<!-- reins:end delegation -->

<!-- reins:begin people v=0.4.0 -->
## What people do

- A person states the requirement, confirms the plan, checks the completion report, merges every pull request (documents and records included), and releases (rc included). A project rule that lets an agent merge does not override this.
- In between, you go on without asking, as far as pushing the work branch and opening its pull request.
- Stop and ask before an irreversible action: a force push to the default branch or a tag, deleting a tag, rewriting the default branch, data or production changes.
- Stop and ask before work that touches a red line (`.agents/harness/policy/common-red-lines.yaml`).
- Stop and ask when a change a person made has an intent you cannot tell.
<!-- reins:end people -->

<!-- reins:begin layout v=0.4.0 -->
## Layout

- `.agents/` — committed: `spec/<NNN>_<slug>/` (`spec.md`, `plan.md` or `plan-<n>.md`), `knowledge/`, `harness/` (settings, gates, templates; `roles/` in the full profile), `skills/`, `audit/<version>.md` (the audits a person asks for). `intent/` and the audits up to 0.3 are records of the old flow: reference material, not current rules.
- `.loctx/` — this machine only (gitignored): `intent/`, `ROADMAP.local.md`, `history/<version>.md`, `reports/`, `context/`, `bindings.local.yaml`, `delegation.local.md`.
- `docs/ROADMAP.md` — the public roadmap.
<!-- reins:end layout -->

<!-- reins:begin notice v=0.4.0 -->
> The blocks marked `reins:begin … reins:end` are written by reins from `.agents/harness/`. A person changes them with `reins config` or `reins update` in a terminal; do not edit them by hand. Everything outside the blocks belongs to the project, and nothing in this repository runs reins while you work.
<!-- reins:end notice -->

<!-- reins:begin language v=0.3.0 -->
## Language

`AGENTS.md`, code, commits, `.agents/` sources: English. Documents the user reads (`intent/`, `.loctx/`, `docs/*.ko.md` if any): ko.
<!-- reins:end language -->
