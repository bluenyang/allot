# AGENTS.md

<!-- reins:reset done -->

<!-- reins:tidy done -->

<!-- reins:mode-changed done -->
<!-- reins:onboarding done -->

## Project

Allot — a self-hosted web app for personal money management: splitting the monthly salary across accounts, tracking subscriptions and payments, and scheduling plan changes. Vue front end, Hono API, PostgreSQL, Better Auth.

## Goals and scope

- Self-hosted and open source. It holds personal financial data: security and privacy come before features.
- Versions, plans and their scope live in `docs/ROADMAP.md` and the specs under `.agents/spec/`, never in this file.
- Login and access features are Better Auth plugins on `apps/api/src/auth.ts`.
- A pnpm workspace of three packages: `packages/core` (`@allot/core`: the pure calculation and the types the app and the server share), `apps/web` (`@allot/web`: Vue) and `apps/api` (`@allot/api`: Hono, the database, Better Auth, MCP). `apps/* → @allot/core`, never the reverse; `apps/web` and `apps/api` never import each other. oxlint `no-restricted-imports` keeps core free of Vue, Node built-ins, the database and the apps. Spec: `.agents/spec/024_monorepo-structure/`.
- The user's real data lives only in `.loctx/scripts/seed-data.ts` (local) and the database; there is no data file in `apps/` or `packages/`.

## Stack and commands

- Vue 3.5 + Vite 8 + TypeScript 6.0 + Tailwind CSS 4 (styles only through its classes; CSS files by kind in `apps/web/src/styles/`: `tailwind.css`, `tokens.css`, `fonts.css`, `base.css`) · Hono 4 on Node · Drizzle ORM 0.45 + postgres.js · PostgreSQL 16 · Better Auth 1.7 · zod 4 · Playwright. Node 26 in Docker, ≥ 24 on the host. TypeScript 6.x (why: `.agents/knowledge/2026-11-16_typescript-6-for-vue-tsc.md`).
- Package manager: **pnpm** only (`packageManager: pnpm@12.18.0`, `pnpm-lock.yaml`). Do not use npm or yarn, and do not add `package-lock.json`.
- Dependencies are pinned to exact versions (`pnpm add -E`; in a package: `pnpm add -E --filter @allot/<web|api|core> <name>`; a tool shared by the whole workspace goes in the root `devDependencies`). The lockfile changes in the same commit as `package.json`; CI-style check: `pnpm install --frozen-lockfile`.
- Build scripts are denied unless set to `true` under `allowBuilds` in `pnpm-workspace.yaml`; add a package there only when it needs one.
- pnpm's `minimumReleaseAge` rejects versions published less than a day ago. Pick the newest version that passes; never add `minimumReleaseAgeExclude` entries to get around it. `minimumReleaseAgeStrict: true` makes `pnpm add` fail instead of adding them silently.
- **Two local servers, two roles.** Order of a change: work on the branch → test on **:15174** → update **:15173** so the user can look → release.
  - **:15174 — the throwaway test server.** Every E2E, API check and screen check runs here, never on :15173. Container `allot-rc` on the dev compose network, read-only, its own database `allot_rc` (non-superuser role) and a seeded test account; it runs the branch under test built as an image (`docker build -t allot:test .`) or a released image, and may be broken or wiped freely. It is the one local server outside `docker/compose.dev.yaml`; take it down when the work is released with `bash scripts/test-server/down.sh` (through `scripts/check-run.sh`, logs under `.loctx/reports/test-server/`). One check uses it at a time: a delegated role is told it is the only one on :15174, and a second one waits.
  - **:15173 — the staging stack the user uses** (`docker/compose.dev.yaml`, values in `docker/.env.dev`: test values copied from `.env.example`, gitignored), open `http://<host>:15173` (LAN); it holds the user's real data, so nothing that writes test data runs against it. It runs a **built snapshot of one commit with node**, never the working tree: `bash scripts/test-server/stage.sh [<commit>]` (through `scripts/check-run.sh`) from the main checkout archives the commit into `.loctx/staging/<sha>/`, builds it in the dev image, backs up the database (`.loctx/backup/`), and restarts the api (`node dist-server/index.mjs` in `apps/api`) and the web (`vite preview`). Editing or switching the main checkout does not change it; never `up --build` it by hand. Update it after the work is done so the user can check — it may be ahead of the latest rc or stable. Only 15173 is published from that stack; api and db stay on the compose network.
- `docker/compose.yaml` is the production example (released image, Traefik) and uses `docker/.env`, the user's real values: never create or read that file, and never start `compose.yaml` locally.
- **A release is done only when** the published image passed its check on :15174, :15173 is staged to the release commit (`stage.sh`), :15174 is down (`down.sh`), and the release's GitHub page is in the state the user asked for (rc: draft prerelease; stable: published). Report it done after all four, each with its log.
  - The published image's check is short: it starts, answers `/healthz`, passes `tests/api/oauth.mjs` and the API checks of what the version changed. The branch's E2E stands for the image's when `git diff --stat <tested head> <release commit>` shows only the version and documents; write that diff in the log. Any other difference: run the changed screens' E2E on the published image too.
  - Known failures: a check that fails only by a known failure counts as passed, and the report says so by name ("passed except the known Dex failure"), never plainly "passed". The list is empty now (its one entry, the Dex sign-in test, was deleted: user, 2026-12-04). A new failure is never added to this list without the user's word.
- **Screen checks per rc:** after an rc is staged on :15173, ask the user for that rc's screen check and record the answer for that rc; a check given once for several rcs is recorded as such, never as one per rc.

| Command | What |
|---|---|
| `pnpm install` | install; also runs `lefthook install` on a host checkout (`prepare`) |
| `pnpm format:check` / `pnpm format` | oxfmt check (gate) / write the format (`.oxfmtrc.json`) |
| `pnpm lint` | oxlint with `.oxlintrc.json` — gate |
| `pnpm typecheck` | every package's `typecheck` (`pnpm -r`: core, api, web with `vue-tsc`) + `tsc -p tsconfig.json` for the root tests — gate |
| `pnpm build` | `vite build` in `apps/web` → `apps/web/dist/` — gate |
| `pnpm test:unit` | unit tests (`tsx --test tests/unit/*.test.ts packages/core/tests/*.test.ts`), no database — gate |
| `pnpm dev` / `pnpm dev:api` | Vite (`apps/web`) / API (`apps/api`) on the host (Docker is the default) |
| `pnpm db:generate` | schema change → new migration in `apps/api/drizzle/` (commit it) |
| `pnpm db:migrate` / `pnpm db:seed [file]` | apply migrations / upsert seed data and the login account |
| `pnpm check:logs <files>` | verify evidence logs made by `scripts/check-run.sh` (rev, command, exit per step; no pipes) |
| `pnpm check:migrations` | migration drift check: `db:generate` must report no schema changes |
| `pnpm review:mark --review <file>` / `--proof <file>` | after a review or re-review (record holds `model:` and `important: <open>`), or after Important fixes proven mechanically (record holds `proof:` lines): marks the branch head cleared for merge |
| `pnpm e2e` | Playwright E2E against a running stack (`BASE`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`) — optional gate, not run by the hooks |
| `node tests/api/crud.mjs create\|verify\|cleanup` | API check (restart api between create and verify) |
| `pnpm build:server` | esbuild bundle of the API (core included) → `apps/api/dist-server/` (production image: `dist-server/`) |
| `docker build -t allot:test .` | production image (root `Dockerfile`, linux/amd64) |
| Actions → **Allot Release** | manual release, run on the user's word: version → tag → gates → `ghcr.io/bluenyang/allot` → draft Release; try `dry_run` first. A version with a hyphen (`0.1.7-rc.3`, `0.1.7-fix.1`) is a prerelease: it never moves the `latest` image tag |

Gates (`.agents/harness/gates.yaml`, order: format → lint → typecheck → build → validity → test; e2e is optional) run before every commit and push through **lefthook** (`lefthook.yml`), which calls `sh .agents/harness/run-gates.sh pre-commit|pre-push`; each run is kept in `.loctx/reports/gates/<tree>.log`. Gates are check-only; never add a command that rewrites files.
- Change `gates.yaml` (and the hook wiring) only on the user's instruction, in a dedicated `config(gates): …` commit that touches nothing else.

## Conventions

- When a version already in work widens (an added rc, a new item), its row in `docs/ROADMAP.md` is updated on that work's branch (`.agents/knowledge/2026-11-26_roadmap-with-scope.md`).
- Default branch: **`master`** (there is no `main`). Work on `type/topic` branches and merge into `master`; never commit to `master` directly.
- Merges go through a **GitHub PR** on origin. There is no CI yet: put the local gate output (typecheck, build, unit tests) and the test summary in the PR body. Before a merge, the PR body names the reviewed head (the review mark's SHA); the merge deletes the branch, remote and local (`--delete-branch`; a worktree on it is removed first).
- Commit messages: `<type>: <summary>` (e.g. `init:`, `chore:`, `feat:`, `fix:`), English. PR titles and bodies are English too.
- A check whose result a report relies on (the branch's tests, re-runs, the release test server) runs through `scripts/check-run.sh`, which stops at the first failure and keeps each step's rev, command, raw output and exit code; the report gives the log's path. `pnpm check:logs` verifies such a log when it is in doubt. A schema change runs `pnpm check:migrations` before its PR. A failed release run's log is saved at once (`gh run view <id> --log-failed`) under `.loctx/reports/<version>/`.
- A change that makes the app refuse input it accepted before — new validation, a stricter schema, a new error for a case that used to pass — is a spec change, also when it fixes a review finding: stop before the commit and ask the user. The same holds for any limit the spec did not state on a table, field or feature that is new and not released yet (a maximum, a precision, a refused value, a narrowed meaning). Delegated work and review requests carry this rule; a reviewer marks each finding whose fix would refuse new input. A change the user approved after the fact is handled by `.agents/knowledge/2026-11-24_post-hoc-limit-approval.md`.
- Before committing a change that replaces or reshapes an input (a field, a picker, a select, a segment, an editor), compare it with the version before the change (`git show <base>:<file>`): every value the old control accepted and stored is still accepted and stored the same way, and no option, view or editor is gone. Add an E2E that saves such an old value and reads it back. Delegated work carries this step in its brief.
- Say what is running, done or blocked only after checking it — the process list, the log, `git log`/`git status` — never from memory or from a report alone; a claim about a tool or hook (what it blocks) is checked in its source or by trying it.
- A delegated brief also carries: one commit per finding or cause (`.agents/knowledge/2026-11-16_commit-per-cause.md`); no amend, rebase or force of any commit; and the check-before-saying rule above for the role's own report — the PM checks a report's claims in the logs before relying on them. The request and the answer are kept as they came under `.loctx/reports/<version>/` (the `implement` skill); a review record names the model that ran it (`model:`, which `review:mark` needs).
- **Simple work: review, no test run on :15174 (the PM's call).** Simple means its effect can be judged from the diff alone: documents and records, copy text, comments, a rename, a small script or test fix. Not simple, whatever the size: input validation or anything that refuses input, data or migrations, auth, routing, money calculations, the release. The review and the gates still run, and the PR body says "tests skipped — simple work: <why>". When in doubt, it is not simple.
- `scripts/guard-review.mjs` (PreToolUse hook in `.claude/settings.json`) allows only `gh pr create --head <branch> [--base|--title|--body-file <v>] [--draft]` and `gh pr merge <number> [--merge|--subject|--body|--body-file <v>|--delete-branch]`, each standing alone (no chaining, `-R`, env prefix or `gh api`). A pull request is opened once the branch is pushed, then reviewed (the `review` skill). `gh pr merge` is refused until the head is cleared: `pnpm review:mark --review <file>` after the first review or a re-review clears it when `important: 0`; `pnpm review:mark --proof <file>` clears Important fixes proven mechanically without a re-review, unless the commits since the review touch a risk path (`RISK_PATHS` in the script: auth, secrets, migrations, money, release, the guards and harness), which need the changed part reviewed again.
- When the work departs from the plan, leave the plan file as it was agreed: collect each departure (what, why, its effect) in the completion report and the PR body. A departure that leaves the spec goes to the user first. This overrides step 5 of the `implement` skill (user, 2026-12-02).
- **Tests carry a validity (`tests/validity.yaml`).** Every test has an entry: its file, exact title, the checked reason it exists and `valid_while` (`spec`, `file`, `rule`, `until`; all must hold). Before running unit or E2E tests, run `pnpm test:validity`: it names each test whose condition no longer holds, each test with no entry and each entry with no test (it only reads; exit 1). Delete every test it names as invalid, with its entry, in a `test: drop … (validity)` commit, then run the tests. A new test is added with its entry in the same commit; a test with no reason of that kind is not added. Gates are not changed for this (`.agents/harness/gates.yaml` needs the user's word).
- Pure calculation goes in `packages/core/src/calc.ts` (imported as `@allot/core/calc`); types in `packages/core/src/data/types.ts`; pages in `apps/web/src/pages/`, shared UI in `apps/web/src/components/`.
- Tests: the calculation's unit tests sit next to it in `packages/core/tests`; unit tests that import the API or the guard scripts are in `tests/unit`; API checks (`tests/api`) and E2E (`tests/e2e`) stay in the root `tests/`. `tests/validity.yaml` names every file by its path.
- Every change goes to the API first; the store takes the server's answer (`apps/web/src/lib/store.ts`). New list editors use `EditSheet` + `useEditor`.
- API bodies are validated with zod in `apps/api/src/validation.ts`; schema changes go through `pnpm db:generate`, never hand-written SQL. A data move that the schema diff cannot express goes in a `drizzle-kit generate --custom` migration.
- **The repository is public** (origin `bluenyang/allot`). Never put the user's real data, account or product names, amounts or personal circumstances in code, copy, docs, commit messages or tests. Their data lives only in `.loctx/` and the database; allocation names are data (`allocation_target`).

## Red lines

- Do not touch Syncthing files: `.stfolder/`, `.stignore`.
- Secret files (`.env*`, keys, certificates — see `.claude/settings.json` deny rules and `common-red-lines.yaml` C4) are never read or edited.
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
