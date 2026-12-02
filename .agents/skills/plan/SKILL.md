---
name: plan
description: Writes one or more plans for a spec — the R-n and D-n each one serves, the files to change and the order, risks, threats, how it is verified and what the person should watch — and records the person's confirmation as one line, agreed with their words. Use when a spec, or part of it, is ready to be built.
---

# plan

Confirming the plan is one of the five things a person does. Nothing is built from a plan they have not
confirmed; after that, the work goes on without asking.

If `references/procedure.md` sits next to this file, read it for the step-by-step procedure.

## What to do
1. Read the spec and what the work touches. Cut the work into plans that can each be reviewed as one pull
   request: one plan for a small spec, several when parts can be built and merged apart.
2. Write each plan next to its spec, as `plan.md` or `plan-<n>.md`, from
   `.agents/harness/templates/plan.md`, in the language of documents the person reads:
   - `from:` the `R-n` and `D-n` it serves;
   - the files to change, in order;
   - risks: what could break, and how you will notice;
   - threats: how the change could be misused or bypassed;
   - verification: the commands to run, what passing looks like, where the raw output goes;
   - what the person should watch in the result.
3. A reviewer may check the plans against the spec first (`pl/plan-reviewer` or `pl/qa-plan-reviewer` in
   the delegation table, if they have a model).
4. Show the person a short summary of each plan and ask them to confirm it.
5. When they confirm, write their words into the plan's front matter as
   `agreed: { at: <date>, words: "<what they said>" }`, set the spec to `status: in-progress`, and commit.
   Never write words the person did not say.
6. When they ask for changes, change the plan and ask again.

## Keep in mind
- A defect fix or a small change can skip the spec and the plan (the fast lane in `implement`).
- Departing from a confirmed plan while building is allowed: `implement` says so and gathers it in the
  completion report. A change that moves the work outside the spec goes back to the person.
