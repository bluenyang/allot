# What AGENTS.md holds

AGENTS.md is read by every agent at the start of every session, and by everyone who takes the project's source. Every line costs attention in every session, so it holds **only what the code cannot tell**: what an agent would get wrong without being told, and could not find out by reading the repository. Procedures belong in skills, which are read when they are needed. This guide is for the project sections — everything outside the `reins:` blocks, which reins writes.

## What belongs

- What the project is and why it exists, in a few lines: its goals and scope.
- The commands to build, check and run it, when they are not obvious from the manifests.
- Conventions that hold for all work and that the code does not show (branches, commits, documents, review).
- Red lines: paths not to touch, secret files, actions never taken.
- A pointer, in one line, to where something longer lives.

## What does not, and where it goes

| It is | It goes to |
|---|---|
| what the code already shows (the folder tree, the stack, the style a linter enforces) | nowhere — the agent reads the code |
| a procedure (how to plan, review, release) | a skill under `.agents/skills/` |
| the current work, progress, what is done and what is next | the roadmap: `docs/ROADMAP.md` when settled, `.loctx/intent/` and `.loctx/ROADMAP.local.md` for ideas |
| a plan for one version | that version's spec and plans under `.agents/spec/` |
| a decision and its reason | a one-line rule in the project sections of AGENTS.md — proposed, written when the user accepts it |
| a decision made once, for one piece of work | that work's spec or plan, or its pull request's completion report |
| personal notes, this machine's settings | `.loctx/` |
| how to contribute | `CONTRIBUTING.md` |
| a long explanation of the design | a document under `docs/`, linked from AGENTS.md in one line |

## Rules of thumb

- If the agent could find it by reading the code, leave it out.
- If a line will be wrong next month, it does not belong here.
- An instruction the user gave once for one item is not a rule. Write a rule only when the user said it is one.
- Prefer a pointer to a file over a copy of its content.
- When you move something out, tell the user what went where; knowledge is only proposed, never written without their word.
