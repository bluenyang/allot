---
name: review
description: Runs the first review of a pull request's diff — correctness only, findings graded Important, Nit or pre-existing — and decides after a fix whether a re-review is needed, by whether the fix can be proven mechanically. Use when work is pushed and its pull request is open, or the person asks for a review.
---

# review

If `references/procedure.md` sits next to this file, read it for the step-by-step procedure.

## The first review
Every pull request gets one. The reviewer is the one in the delegation table (`pl/code-reviewer`, or
`pl/doc-reviewer` for documents); in single mode, a fresh subagent run of your own model. The reviewer gets
the pull request's diff, its `git diff --stat` and the requirements it serves, never this conversation, and
first checks that the files of the diff match that list.

The reviewer looks at correctness only and grades each finding, with its evidence (file:line, a command
and its output):
- **Important** — wrong behaviour, to fix before the merge. Only these block the merge.
- **Nit** — style, naming, a better way.
- **Pre-existing** — a problem the diff did not cause.

A finding without evidence is "cannot confirm", never a pass.

## After the review
1. Nits and pre-existing problems are not fixed in this pull request: write each as an intent in
   `.loctx/intent/`. If one is fixed anyway, it is not reviewed again.
2. Fix each Important finding. When the fix can be proven mechanically, it is not reviewed again. A proof is
   one of: a reproduction test that now passes, the error gone, a grep result, a local edit within the
   flagged lines.
3. When it cannot be proven that way, the changed part alone is reviewed once more. That is the case when
   behaviour outside the fix changed, a design was chosen, the problem cannot be reproduced, or the fix
   touches a risk area: authentication and permissions, secrets, migrations, money and figures, anything
   irreversible.
4. If an Important finding remains after that re-review, report to the person and stop.
5. Put one table in the pull request body: finding → fix → proof or re-review.

## Changes a person made
A change in the diff that a person made is reviewed like the rest. If it is reasonable or its intent is
visible, accept it; if it looks wrong or its purpose is unclear, ask the person before anyone reverts it.

## Keep in mind
- If one language edition of a document changed, compare it with the other edition after the last change.
- A large decision or a disagreement that does not settle goes to `pl/discussion` (every listed model,
  without seeing each other); keep the minority view.
