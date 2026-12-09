---
name: spec
description: Writes a spec under .agents/spec/ from one or more adopted intents — a head with why, the requirements and the rejected alternatives, then requirements R-n, basic design D-n and the questions for the person — proposing design directions and asking instead of deciding alone. Use when the person wants something built.
---

# spec

A spec says what is to be built and why. It is committed, so it is how the team learns what was agreed.

If `references/procedure.md` sits next to this file, read it for the step-by-step procedure.

## What to do
1. Gather the intents the work comes from (`.loctx/intent/`, `status: adopted`) and `docs/ROADMAP.md`.
   Combine those that belong together; leave out what does not belong to this work and say so.
2. Read what the work touches: the code, the specs and plans before it, and the decisions
   recorded in the earlier specs' approvals and in `git log`. A requirement that reverses a recorded decision is named as such.
3. Write `.agents/spec/<NNN>_<slug>/spec.md` (the next free number) from
   `.agents/harness/templates/spec.md`, in the language of documents the person reads:
   - the head: why (the problem, in the person's words), the rejected alternatives and why each was left;
   - requirements `R-n`: what must hold when the work is done, each one checkable;
   - basic design `D-n`: the decisions the plans build on — data shapes, boundaries, names;
   - questions `Q-n`: what only the person can decide, each with the options and your proposal;
   - out of scope.
4. Where the design has a real choice, propose a direction with its reason and ask. Write the person's
   answer under its `Q-n` with their words and the date.
5. Show the person a short summary (five lines or so) and the open questions. Commit the spec with
   `status: draft`; it becomes `in-progress` when a plan is agreed and `done` when the work is finished.

## Keep in mind
- A spec has no work units, checkboxes, approvals or adjustment records. How the work is cut and checked
  belongs to the plans (`plan`); where the work departed from a plan goes into the completion report.
- A reviewer may check the spec against the intents and the person's words before you show it
  (`pl/plan-reviewer` in the delegation table, if it has a model).
- When the person changes the direction, change the spec and say what changed.
