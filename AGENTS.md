# AGENTS.md

<!-- reins:reset done -->

<!-- reins:tidy done -->

<!-- reins:mode-changed done -->
<!-- reins:onboarding done -->

## Project

Allot — a self-hosted web app for personal money management: splitting the monthly salary across accounts, tracking subscriptions and payments, and scheduling plan changes. Vue front end, Hono API, PostgreSQL, Better Auth. Open source; it holds personal financial data, so security and privacy come before features.

- Versions, plans and their scope live in `docs/ROADMAP.md` and the specs under `.agents/spec/`, never in this file. What a release changed: `CHANGELOG.md`. The design system: `DESIGN.md`.
- A pnpm workspace of three packages: `packages/core` (`@allot/core`: the pure calculation and the shared types), `apps/web` (`@allot/web`: Vue), `apps/api` (`@allot/api`: Hono, the database, Better Auth, MCP). `apps/* → @allot/core`, never the reverse; `apps/web` and `apps/api` never import each other; oxlint `no-restricted-imports` keeps core free of Vue, Node built-ins, the database and the apps.
- Login and access features are Better Auth plugins on `apps/api/src/auth.ts`.
- No real data in the repository: there is no data file in `apps/` or `packages/`; a seed data file lives only in the gitignored `.loctx/` and the database.

## Stack and commands

- Vue 3.5 + Vite 8 + TypeScript 6 + Tailwind CSS 4 (styles only through its classes; CSS files by kind in `apps/web/src/styles/`) · Hono 4 on Node · Drizzle ORM + postgres.js · PostgreSQL 16 · Better Auth 1.7 · zod 4 · Playwright. Node 26 in Docker, ≥ 24 on the host.
- **pnpm** only (`packageManager` in `package.json`); never npm or yarn, no `package-lock.json`. Dependencies pinned to exact versions (`pnpm add -E [--filter @allot/<web|api|core>]`; workspace-wide tools in the root `devDependencies`); the lockfile changes in the same commit as `package.json` and `pnpm install --frozen-lockfile` must pass. Build scripts run only for packages set to `true` under `allowBuilds` in `pnpm-workspace.yaml`; add a package there only when it needs one. `minimumReleaseAge` rejects versions under a day old: take the newest that passes, never add `minimumReleaseAgeExclude`.

| Command | What |
|---|---|
| `pnpm format:check` · `lint` · `typecheck` · `build` · `test:validity` · `test:unit` | the gates, in this order (`.agents/harness/gates.yaml`); `pnpm format` writes the format |
| `pnpm e2e` | Playwright against a running stack (`BASE`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`); optional gate, not run by the hooks |
| `node tests/api/crud.mjs create\|verify\|cleanup` | API check (restart the api between create and verify) |
| `pnpm dev` / `pnpm dev:api` | Vite / API on the host (Docker is the default) |
| `pnpm db:generate` · `db:migrate` · `db:seed [file]` · `db:admin` | new migration in `apps/api/drizzle/` (commit it) · apply · upsert seed data and the login account · the admin account only |
| `pnpm check:migrations` · `check:logs <files>` | migration drift (`db:generate` must report no change) · verify `scripts/check-run.sh` logs |
| `pnpm review:mark --review <file>` / `--proof <file>` | clear the branch head for merge |
| `pnpm build:server` · `docker build -t allot:test .` | API bundle → `apps/api/dist-server/` · the production image (linux/amd64) |
| Actions → **Allot Release** | manual, on the user's word: version → tag → gates → `ghcr.io/bluenyang/allot` → draft Release; try `dry_run` first. A hyphenated version (`0.1.7-rc.3`, `0.1.7-fix.1`) is a prerelease and never moves `latest` |

Gates run before every commit and push through **lefthook** (`lefthook.yml` → `.agents/harness/run-gates.sh`); each run is kept in `.loctx/reports/gates/<tree>.log`. Gates are check-only. Change `gates.yaml` or the hook wiring only on the user's instruction, in a dedicated `config(gates): …` commit.

## The two local servers

Order of a change: work on the branch → test on **:15174** → stage **:15173** for the user → release.
This machine's servers, ports, data and backups (local, gitignored): @.loctx/machine.local.md

- **:15174 — the throwaway test server.** Every E2E, API check and agent screen check runs here, never on :15173. Container `allot-rc` on the dev compose network, read-only, its own database `allot_rc` (non-superuser role) and a seeded test account; it runs the branch built as `allot:test` or a released image and may be wiped freely. One check uses it at a time: a delegated role is told it is the only one on :15174, and a second check waits. Take it down when the work is released: `bash scripts/test-server/down.sh`.
- **:15173 — the staging stack the user looks at** (`docker/compose.dev.yaml`). No test run goes against it (E2E and API checks assume a throwaway database). Test data for the user's screen checks may go in through the app's API only, signed in with the stack's own account from inside its api container (its credentials and env values never read or printed), each row noted `테스트 데이터`; the database and its volume are never touched by hand. It serves a **built snapshot of one commit**, never the working tree, and is updated only with `bash scripts/test-server/stage.sh [<commit>]` from the main checkout (it archives and builds the commit into `.loctx/staging/<sha>/`, backs up the database and recreates api and web). Never `up --build` it by hand. Stage the work when it is done so the user can check.
- `docker/compose.yaml` is the production example and uses `docker/.env`, the user's real values: never create or read that file, never start it locally.
- **A release is done only when** the published image passed its check on :15174, :15173 is staged to the release commit, :15174 is down, and the release's GitHub page is in the state the user asked for (rc: draft prerelease; stable: published). Report it done after all four, each with its log.
  - The image's check: it starts, answers `/healthz`, passes `tests/api/oauth.mjs` and the API checks of what the version changed. The branch's E2E stands for the image's when `git diff --stat <tested head> <release commit>` shows only the version and documents (write that diff in the log); any other difference runs the changed screens' E2E on the image too.
  - A check that fails only by a known failure counts as passed and the report names the failure, never plainly "passed". The list is empty; nothing is added to it without the user's word.
- After an rc is staged on :15173, ask the user for that rc's screen check and record the answer for that rc (one answer for several rcs is recorded as such).

## Conventions

- Default branch **`master`** (no `main`); work on `type/topic` branches, never commit to `master`. Commit messages `<type>: <summary>`, English; PR titles and bodies English.
- Merges go through a **GitHub PR**. There is no CI: the PR body holds the local gate output and the test summary and names the reviewed head (the review mark's SHA). The user merges with Rebase and merge: check the PR rebases cleanly. The merge deletes the branch, remote and local (a worktree on it is removed first).
- `scripts/guard-review.mjs` (PreToolUse hook) allows only `gh pr create --head <branch> [--base|--title|--body-file <v>] [--draft]` and `gh pr merge <number> [--merge|--subject|--body|--body-file <v>|--delete-branch]`, each standing alone. A PR is opened once the branch is pushed, then reviewed (the `review` skill). Merge is refused until the head is cleared: `pnpm review:mark --review <file>` after a review with `important: 0`, or `--proof <file>` for Important fixes proven mechanically — not when the commits since the review touch a risk path (`RISK_PATHS`: auth, secrets, migrations, money, release, guards and harness), which need that part reviewed again. A review record names its model (`model:`).
- A check a report relies on (tests, re-runs, the release test server) runs through `scripts/check-run.sh` (stops at the first failure; keeps rev, command, raw output and exit per step) and the report gives the log's path. A schema change runs `pnpm check:migrations` before its PR. A failed release run's log is saved at once (`gh run view <id> --log-failed`) under `.loctx/reports/<version>/`.
- **Spec change — stop and ask.** A change that makes the app refuse input it accepted before (new validation, a stricter schema, a new error for a case that passed) is a spec change, also when it fixes a review finding: stop before the commit and ask the user. The same for any limit the spec did not state on a new, unreleased table, field or feature (a maximum, a precision, a refused value, a narrowed meaning). Delegated work and reviews carry this rule; a reviewer marks each finding whose fix would refuse new input.
- **Input parity.** Before committing a change that replaces or reshapes an input (a field, a picker, a select, a segment, an editor), compare it with the version before (`git show <base>:<file>`): every value the old control accepted and stored is still accepted and stored the same way, and no option, view or editor is gone. Add an E2E that saves such an old value and reads it back. Delegated work carries this step.
- **Check before saying.** Say what is running, done or blocked only after checking it (the process list, the log, `git log` / `git status`), never from memory or a report alone; a claim about a tool or hook is checked in its source or by trying it. The PM checks a report's claims in the logs before relying on them.
- A delegated brief also carries: one commit per finding or cause; no amend, rebase or force of any commit; the check-before-saying rule for the role's own report. The request and the answer are kept as they came under `.loctx/reports/<version>/`.
- A departure from the plan leaves the plan file as agreed and goes, with its why and effect, into the completion report and the PR body; a departure from the spec goes to the user first. This overrides step 5 of the `implement` skill.
- **Simple work: review, no test run on :15174 (the PM's call).** Simple means its effect can be judged from the diff alone: documents and records, copy text, comments, a rename, a small script or test fix. Not simple, whatever the size: input validation or anything that refuses input, data or migrations, auth, routing, money calculations, the release. The review and the gates still run; the PR body says "tests skipped — simple work: <why>". When in doubt, it is not simple.
- **Tests carry a validity (`tests/validity.yaml`).** Every test has an entry: file, exact title, the reason it exists and `valid_while` (`spec`, `file`, `rule`, `until`; all must hold). Before running unit or E2E tests run `pnpm test:validity`; delete every test it names as invalid, with its entry, in a `test: drop … (validity)` commit, then run the tests. A new test comes with its entry in the same commit; a test with no such reason is not added.
- When a version in work widens (an added rc, a new item), its row in `docs/ROADMAP.md` is updated on that work's branch.
- Pure calculation in `packages/core/src/` (imported as `@allot/core/...`), shared types in `packages/core/src/data/types.ts`; pages in `apps/web/src/pages/`, page logic in `apps/web/src/features/`, shared UI in `apps/web/src/components/ui/`. Unit tests of the calculation in `packages/core/tests`, unit tests that import the API or the guards in `tests/unit`, API checks in `tests/api`, E2E in `tests/e2e`.
- Every change goes to the API first; the store takes the server's answer (`apps/web/src/lib/store.ts`). Editors use the kit's `Dialog` with `useEditor`. API bodies are validated with zod in `apps/api/src/validation.ts`; schema changes go through `pnpm db:generate`, never hand-written SQL (a data move the diff cannot express: `drizzle-kit generate --custom`).
- **The repository is public** (`bluenyang/allot`). Never put the user's real data, account or product names, amounts or personal circumstances in code, copy, docs, commit messages or tests; allocation names are data.

## Red lines

- Do not touch Syncthing files: `.stfolder/`, `.stignore`.
- Secret files (`.env*`, keys, certificates — `.claude/settings.json` deny rules, `.agents/harness/policy/common-red-lines.yaml`) are never read or edited. Two exceptions, given by the user: `docker/.env.dev`, which the agent creates from `docker/.env.example` with random test values and uses only with `docker/compose.dev.yaml`; and `.loctx/rc/allot-rc.secrets` (mode 600), which the PM creates with random test values for the release test server and uses only to start `allot-rc` (the test account's password goes to the user in the chat). Neither applies to `docker/.env` or any other env file.
- A command that loads an env file reads it: `docker compose` with an `env_file:` (`up`, `run`, `config` without `--no-env-resolution`), `source`/`.`, `dotenv`, `direnv`, `cat`/`grep` on it. Locally only `docker/compose.dev.yaml` runs; compose files are checked with `--env-file docker/.env.example config --no-env-resolution`; output that could hold env values is never written to a file before it is checked. `scripts/guard-env.mjs` is the PreToolUse hook that enforces this.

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
