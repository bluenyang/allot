---
name: retro
description: Looks back on a finished version — history, completion reports, any audit — and proposes improvements to AGENTS.md, the skills and the harness, and knowledge candidates; applies only what the person accepts, then cleans up the version's working files. Optional; run only when a person asks for it.
disable-model-invocation: true
---

# retro

Run this only when a person asks for it. The retro is optional; nothing waits for it.

## What to do
1. Read the version's records: `.loctx/history/<version>.md`, the specs and plans, the completion reports
   and pull requests, `.agents/audit/<version>.md` if there is one, and the release. Look for repeats: the
   same failure, the same question asked twice, the same departure from a plan.
2. Propose changes to the project sections of AGENTS.md, to the skills and to the harness (the
   `pl/retrospector` in the delegation table does this if it has a model). List apart the proposals about
   the harness itself — a skill, a block, a role — that another project would meet too, so the person can
   take them to reins.
3. Propose knowledge candidates: decisions and failures that came up twice or more
   (`grep -l 'decisions:.*<keyword>' .loctx/history/* .agents/knowledge/*`). For each, the title, where it
   appeared (file paths), and a draft of the decision, the reason and where it applies. When an entry
   already covers it, propose updating that entry. If nothing repeated, write "knowledge candidates: none".
4. Apply only what the person accepts: the project sections of AGENTS.md and `.agents/knowledge/` entries
   yourself; reins' files only through `reins config` or `reins update`, which the person runs.
5. Write the summary into `.loctx/history/<version>.md` from `.agents/harness/templates/history.md`:
   decisions, and a summary of the logs about to be deleted. Then delete `.loctx/reports/<version>/` and
   the gate logs of the version under `.loctx/reports/gates/`.
6. Report what was applied and stop.
