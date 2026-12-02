<!-- reins:begin delegation v=0.4.0 -->
{{DELEGATION}}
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

`AGENTS.md`, code, commits, `.agents/` sources: English. Documents the user reads (`intent/`, `.loctx/`, `docs/*.ko.md` if any): {{LANGUAGE}}.
<!-- reins:end language -->
