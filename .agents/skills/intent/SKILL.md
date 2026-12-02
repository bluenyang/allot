---
name: intent
description: Sorts out an idea with the person — researches what is already there, objects or offers another option when the idea does not hold up, asks why, what, how and what it should end up as — and keeps it as a local note under .loctx/intent/; what the person settles goes into docs/ROADMAP.md. Use when the person talks about an idea, a problem or something they may want later.
---

# intent

An intent is a local note of one idea: what was asked, what you found, what was answered. It is not a
contract and nobody approves it. Many pile up; they are dropped or changed as the person thinks.

If `references/procedure.md` sits next to this file, read it for the step-by-step procedure.

## What to do
1. Look before you ask. Read what touches the idea: the code, `docs/ROADMAP.md`, `.loctx/ROADMAP.local.md`,
   the other notes in `.loctx/intent/`, the specs in `.agents/spec/`, `.agents/knowledge/`, and the decisions
   in history (`grep -l 'decisions:.*<keyword>' .loctx/history/* .agents/knowledge/*`).
2. Say what you found. If the idea does not hold up — it is already there, it conflicts with a recorded
   decision, a smaller change gets the same result, it costs more than it brings — say so with the evidence
   and offer another option. Do not raise again a proposal the person already rejected.
3. Ask what the files cannot tell you, in one batch, each question with your proposed answer:
   - why: the problem, and who has it;
   - what: what changes for the person or the user of the project;
   - how: the direction, when there is a choice;
   - the end: what it should look like when it is done, and what is left out.
4. Write the note to `.loctx/intent/<YYYY-MM-DD>_<slug>.md` from `.agents/harness/templates/intent.md`,
   in the language of documents the person reads. Keep their words; mark your own reading as yours. Update
   the same note as the talk goes on.
5. Set `status:` as the person decides: `idea` while it is open, `adopted` when they settle it, `dropped`
   when they let it go. Never delete a note yourself.
6. When the person settles an idea, write it into `docs/ROADMAP.md` as a main change of the version it
   belongs to (and into its other language edition, if the project keeps one). Only what they settled goes
   there.

## Keep in mind
- Naming a version says where an idea belongs; it does not start the work.
- `.loctx/` is not committed. The agreed gist reaches others through the spec's head (`spec`).
- A large or unclear idea: get opinions given without seeing each other (`pl/discussion` or
  `advisor/committee` in the delegation table, if they have a model) and show where they differ.
