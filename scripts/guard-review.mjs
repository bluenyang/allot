#!/usr/bin/env node
// Claude Code PreToolUse hook for Bash: PR commands only in their canonical forms, and `gh pr merge` only
// when every Important finding of the branch's review is handled (the review skill of reins 0.4).
// `gh pr create` needs no mark: the pull request is opened first and reviewed after.
//
// Record: .loctx/reviews/<branch>.sha (the branch name percent-encoded). The .loctx is the common one,
// next to the git common dir (the main checkout's), also when the mark is written from a linked worktree
// (the rule of scripts/test-server/common.sh). Its first line is the cleared head — the commit up to which
// no Important finding is open — or `none`; then `reviewed: <sha>` (what the last review saw),
// `review: <file>` and, after a proof, `proof: <file>`. A merge is allowed when the cleared head is the
// pull request's head.
//   pnpm review:mark --review <file> [<branch> [<sha>]]   after the first review or a re-review. <file> holds
//       `model: <name>` (one of the pl/code-reviewer or pl/doc-reviewer models when .loctx/delegation.local.md
//       names them) and `important: <n>`, the Important findings still open; 0 clears the head.
//   pnpm review:mark --proof <file> [<branch> [<sha>]]    after Important fixes proven mechanically (a
//       reproduction test that now passes, the error gone, a grep result, a local edit within the flagged
//       lines). <file> holds a `proof: ...` line per fix. It clears the head without a re-review unless the
//       commits since the last review touch a risk path (RISK_PATHS): those need the changed part reviewed again.
//
// Activate the hook in .claude/settings.json (the user's file; the agent never edits settings):
//   { "hooks": { "PreToolUse": [ { "matcher": "Bash", "hooks": [
//       { "type": "command", "command": "node \"$CLAUDE_PROJECT_DIR/scripts/guard-review.mjs\"" } ] } ] } }
//
// Exit 2 blocks the call and shows the reason to the agent; exit 0 lets it run.
// Self-test: node scripts/guard-review.mjs --test
import { fileURLToPath } from 'node:url'

import { hook } from './guard-review/hook.mjs'
import { mark } from './guard-review/mark.mjs'
import { selfTest } from './guard-review/selftest.mjs'

export { isCandidate } from './guard-review/candidate.mjs'
export { check, decide, tokenize } from './guard-review/check.mjs'
export { commonRoot, parseRecord, recordFile, reviewerModels } from './guard-review/record.mjs'
export { DEFAULT_REFS, RISK_PATHS, riskFiles } from './guard-review/risk.mjs'
export { FORMS } from './guard-review/text-rules.mjs'

// Threat model: this hook stops the agent's own accidental or habitual PR create/merge without a
// review mark, including shell-quoting variants. It is not a sandbox against deliberate obfuscation
// (decoding a payload and piping it to a shell); AGENTS.md's red lines already forbid that.
// Detection is safe by default: every command line is read as text (any reading that spells a PR
// operation), exactly as before. The one exemption is a whole line of plain data commands
// (scripts/shell-words.mjs parses it): echo, printf, grep, cat, head, tail, wc, `git commit -m`,
// read-only `gh`, the file and listing programs of DATA_PROGS and git with the options of GIT_OPTS (retro 0.1.8),
// with no env assignment, wrapper or unlisted option, joined
// only by ; && || | and newlines. One other command anywhere puts the whole line back under the text
// rules. Input the parser cannot handle (too large or nested) is refused.
// Known limit (retro 0.1.8 follow-up; user: "셋 고치고, 확인 리뷰로 끝"): the exemption trusts a small shell parser.
// The one-line spellings the reviews of that follow-up found (abbreviated options, quoted, glued or named-descriptor
// redirections, here-strings, brace and glob expansion, flags that take the next word) each have a test in
// tests/unit/guard-review.test.ts that keeps the line a candidate; a shell trick they did not try may still pass.
// Two tool calls (write a config or hook file, then run git) are outside a one-line check, as before.
//

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [a, ...rest] = process.argv.slice(2)
  if (a === '--test') selfTest()
  else if (a === '--mark') mark(rest)
  else hook()
}
