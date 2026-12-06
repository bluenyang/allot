import assert from 'node:assert/strict'
import { rmSync } from 'node:fs'
import { test } from 'node:test'

// @ts-expect-error plain .mjs without types
import { isCandidate } from '../../scripts/guard-review.mjs'
import { script, setup } from './guard-review-setup'

test('create: needs the pushed branch, not a review mark (reins 0.4: the pull request is opened, then reviewed)', () => {
  const t = setup()
  try {
    const create = 'gh pr create --base master --head feat/x'
    assert.equal(t.hook(create).status, 2) // not on origin
    assert.match(t.hook(create).stderr, /push the branch first/)
    t.git('push', '-q', 'origin', 'feat/x')
    const first = t.git('rev-parse', 'HEAD')
    assert.equal(t.hook(create).status, 0) // no mark yet: allowed
    for (const c of [
      'gh pr create --base master --head owner1:feat/x',
      'gh pr create --head=feat/x',
      'gh pr create -Hfeat/x',
      'gh pr create -H feat/x',
      'gh pr create',
      'gh -R o/r pr create --head feat/x',
      'GH_REPO=o/r gh pr create --head feat/x',
      '/usr/bin/gh pr create --head feat/x',
      'git push origin feat/x && gh pr create --head feat/x',
      'gh api -X POST repos/o/r/pulls',
      'gh api --raw-field=title=x repos/o/r/pulls',
    ])
      assert.equal(t.hook(c).status, 2, c)
    assert.equal(t.hook('git push -u origin feat/x').status, 0)
    assert.equal(t.hook(null).status, 0)
    // local ahead of origin: only local != remote can block
    t.commit('2')
    const ahead = t.hook(create)
    assert.equal(ahead.status, 2)
    assert.match(ahead.stderr, /differs from origin/)
    // pushed, not reviewed: still allowed
    t.git('push', '-q', 'origin', 'feat/x')
    assert.equal(t.hook(create).status, 0)
    // reviewed local branch, other branch on origin: head names the branch whose tip is checked
    t.git('branch', 'feat/y', first)
    assert.equal(t.hook('gh pr create --head feat/y').status, 2) // feat/y not on origin
  } finally {
    rmSync(t.root, { recursive: true, force: true })
  }
})

test('create: branch on origin but not local is blocked by the local-branch check only', () => {
  const t = setup()
  try {
    t.git('push', '-q', 'origin', 'feat/x')
    assert.equal(t.sh(t.dir, 'node', [script, '--mark', '--review', t.review]).status, 0) // reviewed, recorded at the remote tip
    const create = 'gh pr create --head feat/x'
    assert.equal(t.hook(create).status, 0)
    t.git('checkout', '-q', '-b', 'other')
    t.git('branch', '-D', 'feat/x')
    const r = t.hook(create)
    assert.equal(r.status, 2)
    assert.match(r.stderr, /no local branch feat\/x/)
  } finally {
    rmSync(t.root, { recursive: true, force: true })
  }
})

test('hook input: candidates must be readable JSON with a string command', () => {
  const t = setup()
  try {
    const raw = (input: string) => t.sh(t.dir, 'node', [script], input, t.env).status
    assert.equal(raw('not json'), 0)
    assert.equal(raw('{}'), 0)
    assert.equal(raw('{"tool_input":{}}'), 0)
    assert.equal(raw('not json gh pr merge 5'), 2)
    assert.equal(raw('{"tool_input":{"command":"gh pr merge 24"}'), 2) // truncated
    assert.equal(raw('{"tool_input":{"command":["gh pr merge 24"]}}'), 2) // not a string
    assert.equal(raw('{"tool_input":{"command":"git push x && gh pr merge 24"}}'), 2)
    assert.equal(raw('{"tool_input":{"command":"gh pr mer\\\\ge 24"}}'), 2)
    for (const sep of ['\t', '\n', '\u00a0', '\u2003']) {
      const cmd = ['gh', 'pr', 'merge', '24'].join(sep)
      assert.equal(
        isCandidate(JSON.stringify({ tool_input: { command: cmd } })),
        true,
        JSON.stringify(sep),
      )
      assert.equal(raw(JSON.stringify({ tool_input: { command: cmd } })), 2, JSON.stringify(sep))
    }
    // hand-written escapes, as the raw text a client might send
    for (const e of [
      'gh\\tpr\\tmerge\\t24',
      'gh\\u0020pr\\u0020merge 24',
      'gh\\npr\\nmerge 24',
      '\\u0067h pr merge 24',
    ])
      assert.equal(raw(`{"tool_input":{"command":"${e}"}}`), 2, e)
    // unparseable JSON: only the decoded-escape reading can see the command
    for (const e of ['gh\\tpr\\tmerge\\t24', 'gh\\npr\\nmerge 24'])
      assert.equal(raw(`{"tool_input":{"command":"${e}"}`), 2, `truncated ${e}`)
    for (const c of [
      "gh pr $'\\155erge' 24",
      "gh pr $'\\x6derge' 24",
      'gh pr ${x}ge 24',
      'gh pr $(echo merge) 24',
    ])
      assert.equal(t.hook(c).status, 2, c)
    // shell line continuations inside words (review 5): bash joins them, so must the hook
    for (const c of [
      'g\\\nh pr merge 24',
      'gh p\\\nr merge 24',
      'gh pr mer\\\nge 24',
      'gh pr crea\\\nte --head x',
    ])
      assert.equal(t.hook(c).status, 2, JSON.stringify(c))
    for (const c of ['gh pr comment 24 --body-file f', "printf '%s\\n' x"])
      assert.equal(t.hook(c).status, 0, c)
    // fail closed: deeply nested or oversized input is refused with exit 2, not a crash
    assert.equal(t.hook('$('.repeat(20000) + 'gh pr merge 1' + ')'.repeat(20000)).status, 2)
    assert.equal(t.hook('echo ' + 'x '.repeat(80000)).status, 2)
    for (const c of [
      'echo "unterminated',
      "echo 'unterminated",
      'codex exec - < prompt.md; echo $(x',
    ])
      assert.equal(t.hook(c).status, 2, c)
    assert.equal(t.hook('codex exec - < prompt.md').status, 0) // no PR operation in its text
    assert.equal(t.hook("printf 'Run gh pr merge 1' > p; codex exec - < p").status, 2)
    for (const c of [
      '2>/dev/null gh pr merge 1',
      'find . -exec gh pr merge 1 \\;',
      'sudo -u root gh pr merge 1',
    ])
      assert.equal(t.hook(c).status, 2, c)
    // text that only mentions a PR operation is data (false positives of 0.1.4)
    for (const c of [
      'echo "gh pr edit 28; gh pr merge 28" > prompt.md',
      "grep -n '^codex$' list.txt",
      "python3 - <<'EOF'\nprint('PR 28 merge; create notes')\nEOF",
    ])
      assert.equal(t.hook(c).status, 0, c)
    for (const c of [
      'echo x && gh pr merge 24',
      'sh -c "gh pr merge 24"',
      'env GH_REPO=o/r gh pr create --head b',
    ])
      assert.equal(t.hook(c).status, 2, c)
    // a Bash call without a string command is refused; a command-less non-Bash input is not
    assert.equal(raw('{"tool_name":"Bash","tool_input":{}}'), 2)
    assert.equal(raw('{"tool_name":"Bash","tool_input":{"command":5}}'), 2)
    assert.equal(raw('{"tool_name":"Bash"}'), 2)
    assert.equal(raw('{"tool_name":"Read","tool_input":{}}'), 0) // checked as merge; fake gh is not set up for it here
    for (const c of [
      'git push -u origin x',
      'gh pr view 24',
      'gh pr checks 24',
      'gh pr edit 24 --body-file f',
      'gh pr close 22',
      'git commit -F msg.txt',
    ])
      assert.equal(t.hook(c).status, 0, c)
  } finally {
    rmSync(t.root, { recursive: true, force: true })
  }
})
