---
name: gates
description: Designs and tidies the project's gates with the user — which checks run, for which areas and at which hook stage — proposing what to take out before what to add, and changes .agents/harness/gates.yaml in a commit of its own. Use when the user wants to change the gates, a gate is slow, always fails or runs for nothing, or the hooks run too much or too little.
---

# gates

The gates are the project's own checks. `.agents/harness/run-gates.sh` reads `.agents/harness/gates.yaml` each
time a hook runs it; the user decides what is in that file, with you.

## How gates.yaml is read
- `areas:` names path globs from the repository root: `*` stays within a directory, `**` crosses them, `?` is
  one character. Quote a glob that starts with `*` (`"*.md"`).
- A gate's `areas:` lists area names. A gate without `areas` always runs. `on:` lists the hook stages it runs
  at (`pre-commit`, `pre-push`); without `on` it runs at every stage.
- At `pre-commit` and `pre-push` the script works out the changed files (the staged files; the pushed commits)
  and runs a gate only when a changed file is in one of its areas. When it cannot tell, every area counts.
  Any other stage (`manual`, `ci`, `audit`, …) runs every required gate. The full check belongs to CI.
- Block style only: lists as `- item` lines, no `{ }` or `[ ]`. Another shape stops the script before any gate
  runs. `optional: true` keeps a gate out of the hooks.
- Each run's log (`.loctx/reports/gates/<tree>.log`) says which gates ran, which were skipped and why.

## Procedure
1. Read `gates.yaml`, the scripts and targets the gates call, the CI workflows, and the recent gate logs. If
   the user ran `reins config gates --refresh`, read `.loctx/gates-refresh.md`; you never run reins yourself.
2. Propose what to take out or tidy first, each with its evidence: a gate that always fails, one that is slow
   for what it catches, two that run the same thing (or one another script already runs), one whose script or
   target is gone, an area no gate names, a gate that runs for areas it does not check.
3. Then propose what to add or narrow: areas for a gate that runs for every change, a slow gate moved to
   `pre-push`, a check CI runs that the hooks miss. Narrowing a gate means it runs less: say what would no
   longer be checked before the commit and where it is still checked.
4. A gate that fails: show the failure and ask the user before you change the gate or the code it checks.
   Never weaken, skip or delete a failing gate to get a commit through.
5. Apply what the user accepts to `gates.yaml` and nothing else, in a commit of its own
   (`chore(gates): …`) that names what changed and why, so the user can read it alone. Run
   `sh .agents/harness/run-gates.sh manual` once and give the log's path.

## Never
- Edit `.agents/harness/run-gates.sh` or the hook files: reins writes them.
- Change `gates.yaml` in the same commit as other work, or without the user's word.
- Narrow an area or a stage so that a check you are about to fail does not run.
