---
name: implement
description: Builds what a confirmed plan says, the way the person asked (directly, with subagents, through another vendor's model, in parallel), commits at meaningful units, pushes the work branch, opens the pull request and writes the completion report; also handles the fast lane for small fixes and changes a person made by hand. Use when a plan is agreed, or the person asks for a fix or to continue.
---

# implement

If `references/procedure.md` sits next to this file, read it for the step-by-step procedure.

## What to do
1. Work on a branch `type/topic` taken from a freshly pulled default branch; never commit on the default
   branch.
2. Build the way the person said: yourself, with subagents, through a role in the delegation table, in
   parallel. If they said nothing, follow the delegation table. Hand a role the files and decisions it
   needs, and keep the request and its answer as they came under `.loctx/reports/<version>/`.
3. Build so that each requirement holds everywhere it applies, never only so a check passes.
4. Commit at meaningful units: each commit is a point you can revert to without taking other working
   work with it. Name the spec items in the message (`R-n`, the plan). The hooks run the gates; never
   bypass them (`--no-verify`) or hide a failing exit code.
5. When the work departs from the plan, change the plan file, say so in one line, and go on. A departure
   that leaves the spec goes back to the person first.
6. Push the work branch and open the pull request. That is as far as you go: the person merges and
   releases. A branch behind the default branch is rebased and pushed with
   `git push --force-with-lease origin <branch>`, naming the branch.
7. Get the first review (`review`), then write the completion report to the person and into the pull
   request body: what changed; a short summary of the structure; where it departed from the plan;
   verification results with the raw log paths; "fast lane" if it was one; the review table.

## The fast lane
A defect fix or a small change goes without a spec or a plan when it stays within one area of
`.agents/harness/gates.yaml` and touches no public entry point, schema, dependency or migration. There is
no size limit: you judge. It still gets the first review, and the completion report says "fast lane".

## Changes a person made
Before you build on code a person changed (their commits, or edits in the working tree), read the change.
If it is reasonable or its intent is visible, accept it and build on it. If it looks wrong or you cannot
tell what it is for, ask the person before you change or revert it.

## Stop and find the cause
- The same work failed twice; check output is empty or doubtful; a pass has no raw output behind it.
- An irreversible action (force push to the default branch or a tag, deleting a tag, data or production
  changes) or a red line (`.agents/harness/policy/common-red-lines.yaml`): ask the person.
- When the person interrupts, write the resume point in `.loctx/context/handoff-<topic>.md`.
