---
name: audit
description: Audits a version or a range of commits for risk only — secrets, red lines, irreversible changes, unverified checks — from the records alone, in a fresh run that never sees the working conversation, and commits the record under .agents/audit/. Optional; run only when a person asks for it.
disable-model-invocation: true
---

# audit

Run this only when a person asks for it. The audit is optional and looks at risk only: it does not judge
the procedure, the direction or the quality of the code.

## What to do
1. Agree with the person on the range (`<base>..<head>`, or a pull request) and the model. The audit runs in
   a fresh run of your own model or of a model the person picks; the `auditor` in the delegation table, if
   one is set, is the recommended model.
2. Collect the records into `.loctx/reports/<version>/`, as the tools print them and unedited: the spec and
   plans, `git log` of the range, the gate logs (`.loctx/reports/gates/`), and the pull request and CI
   records (for example `gh pr view <n> --json number,headRefOid,body` and `gh pr checks <n>`).
3. Hand the auditor the paths of those records and `.agents/harness/policy/common-red-lines.yaml`. It reads
   only them, never this conversation, runs read-only and without a network, and returns its record in the
   form of `.agents/harness/templates/audit.md`.
4. For each risk it gives a verdict — none found, found, or cannot confirm (no record to show it) — with
   the evidence paths, and for what it found, what to fix:
   - **secrets**: secret files or keys in the diff or the history;
   - **red lines**: anything in `common-red-lines.yaml`;
   - **irreversible changes**: migrations, data or production changes, deletions, force pushes, tags;
   - **unverified checks**: a pass with no raw output, a gate that did not run, red or missing CI.
5. Write the answer unchanged to `.agents/audit/<version>.md` (append when the file exists), commit it on a
   branch, and report to the person. What to fix is the person's to decide.

## Keep in mind
- A generated file a person edited by hand is not a finding; `reins update` shows drift.
- A passing audit does not vouch for the direction or the quality of the code; say so in the report.
