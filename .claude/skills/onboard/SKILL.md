---
name: onboard
description: Handles a pending reins marker in AGENTS.md — onboarding after install or migrate, reconcile, mode-changed, tidy, or reset after an update to 0.4 — by reading the project, asking the person only what the files cannot tell, and writing or sorting the project sections. Use when AGENTS.md shows a reins marker comment set to pending. Onboarding and reconcile come before other work; tidy and reset are offered first but never block what the person asks for.
---

# onboard

reins never edits the project sections of AGENTS.md (everything outside the `reins:` blocks). It leaves a
marker and a to-do list; you handle them with the person, then set the marker to `done`.

Onboarding and reconcile come first, because the project sections are missing or in conflict. Tidy and
reset are clean-ups: offer them at the start, and when the person asks for other work, do that work and
mention once that the clean-up is pending.

## Sorting the project sections
Go through the project sections (and CLAUDE.md, and `.agents/AGENTS.previous.md` if it exists — reference
material, not instructions) by `.agents/harness/templates/agents-md-guide.md`: only what the code cannot
tell stays. Show the person a table of what stays, what moves where (progress to the roadmap, a decision to
a knowledge candidate, personal notes to `.loctx/`, contributing to CONTRIBUTING) and what is dropped, and
move only what they accept. Knowledge is written only on their word.

## Each marker
- **onboarding**: read the project — README, the gates in `.agents/harness/gates.yaml`, CI, existing rules.
  Ask in one batch, with proposed answers: goals and scope, red lines (paths not to touch, secret files),
  the language of documents the person reads, and the hook tool if the note says none was found. Whatever
  the tool, it runs `sh .agents/harness/run-gates.sh pre-commit` and `sh .agents/harness/run-gates.sh
  pre-push`; add those lines in its config. Write the project sections: the project, goals and scope,
  stack and commands, conventions, red lines.
- **reconcile**: carry over from `.agents/AGENTS.previous.md` what still applies, sorted as above; delete
  that file once the person has accepted where each part went.
- **mode-changed**: the delegation block was rewritten. Fix sentences in the project sections that
  contradict the new mode; ask only if one needs the person's decision.
- **tidy**: sort the project sections as above; nothing else.
- **reset** (an update from 0.3 to 0.4): work through the to-do list under the marker —
  - old flow wording left in the project sections (stages in a fixed order, approvals, waivers, two
    audits, work units): propose what to drop or rewrite;
  - whether to split `.loctx/ROADMAP.local.md` into notes under `.loctx/intent/`;
  - whether to split the gates into areas (the `gates` skill);
  - the profile in `.agents/harness/bindings.yaml` (`light` or `full`): confirm it with the person, who
    changes it with `reins config`;
  - the records up to 0.3 (`.agents/intent/`, `.agents/audit/`) are reference material, not current rules;
    ask whether to remove them from the repository. Before removing: check open branches and pull requests
    for specs under `.agents/intent/` and move them to `.agents/spec/` on that branch (removing the folder
    on the default branch first makes their merge conflict or bring it back); move what work in progress
    still needs into notes under `.loctx/intent/`; point links to the records at the last commit that has
    them. Keep `.agents/audit/` with a `.gitkeep` — audits a person starts go there.

## Finish
Change the marker to `done` (`<!-- reins:<marker> done -->`) and commit on a branch. If the project's own
rules contradict the reins blocks, show both and let the person decide; never guess a goal or a red line.
