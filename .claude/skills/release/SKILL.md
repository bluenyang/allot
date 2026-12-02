---
name: release
description: Writes the release documents for a version — changelog entry, release notes, roadmap state, README status — in a pull request, and tells the person which button or command cuts the release; the person presses it. Run only when a person asks for it.
disable-model-invocation: true
---

# release

Run this only when a person asks for it. Releasing, rc included, is one of the five things a person does.

## What to do
1. Find how the repository releases: its release workflows, tags, changelog and version files,
   `.agents/harness/install.yaml` (`release:`), the release notes of the last version.
2. On a branch, write the release documents from the merged work: the changelog entry, the release notes,
   the state of the version in `docs/ROADMAP.md` (and its other language edition), the README status. Take
   the content from the completion reports and pull requests, not from memory.
3. Push the branch and open the pull request. The person merges it.
4. Tell the person exactly what cuts the release — the workflow and its inputs, the tag, the publish
   command — and where to check the result. Do not run it: merging, publishing, creating a release and
   dispatching a workflow are a person's, and the deny rules in `.claude/settings.json` block them.
5. A defect found in an rc is fixed on a work branch like any other change (`implement`, `review`); the
   person cuts the next rc.

## Never
- Run `gh pr merge`, `npm publish`, `gh release create`, `gh workflow run`, or push to the default branch.
- Force-push the default branch or a tag, delete a tag, or rewrite the default branch.
