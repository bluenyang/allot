import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { test } from 'node:test'

// @ts-expect-error plain .mjs without types
import { recordFile } from '../../scripts/guard-review.mjs'
import { script, setup } from './guard-review-setup'

test('--mark: branch must exist, sha must be tip or ancestor', () => {
  const t = setup()
  try {
    const first = t.git('rev-parse', 'HEAD')
    t.commit('2')
    t.git('branch', 'other', first)
    t.git('checkout', '-q', '--orphan', 'unrelated')
    writeFileSync(join(t.dir, 'b'), 'x')
    t.git('add', 'b')
    t.git('commit', '-q', '-m', 'orphan')
    const orphan = t.git('rev-parse', 'HEAD')
    t.git('checkout', '-q', 'feat/x')
    assert.equal(
      t.sh(t.dir, 'node', [script, '--mark', '--review', t.review, 'feat/x', first]).status,
      0,
    ) // ancestor
    assert.equal(
      t.sh(t.dir, 'node', [script, '--mark', '--review', t.review, 'feat/x', orphan]).status,
      1,
    ) // unrelated
    assert.equal(t.sh(t.dir, 'node', [script, '--mark', '--review', t.review, 'nope']).status, 1) // no branch
    assert.equal(
      t.sh(t.dir, 'node', [script, '--mark', '--review', t.review, 'feat/x', 'deadbeef']).status,
      1,
    )
    // feat/a and feat__a keep separate records
    t.git('branch', 'feat/a')
    t.git('branch', 'feat__a', first)
    assert.equal(t.sh(t.dir, 'node', [script, '--mark', '--review', t.review, 'feat/a']).status, 0)
    assert.equal(t.sh(t.dir, 'node', [script, '--mark', '--review', t.review, 'feat__a']).status, 0)
    assert.notEqual(recordFile(t.dir, 'feat/a'), recordFile(t.dir, 'feat__a'))
  } finally {
    rmSync(t.root, { recursive: true, force: true })
  }
})

test('--mark: needs a review record with a model line, matching the delegation table when there is one', () => {
  const t = setup(join(resolve('.'), '.loctx', 'scratch'))
  try {
    const mark = (...a: string[]) => t.sh(t.dir, 'node', [script, '--mark', ...a])
    const head = t.git('rev-parse', 'HEAD')
    const rec = recordFile(t.dir, 'feat/x')
    const refused = mark()
    assert.equal(refused.status, 1)
    assert.match(refused.stderr, /pnpm review:mark --review <file>/)
    assert.equal(mark('feat/x').status, 1) // the old form
    assert.equal(mark('--review').status, 1)
    assert.equal(mark('--review', join(t.root, 'missing.md')).status, 1)
    const nomodel = join(t.root, 'nomodel.md')
    writeFileSync(nomodel, '# review\nno model here\n')
    assert.match(mark('--review', nomodel).stderr, /model: <name>/)
    assert.throws(() => readFileSync(rec, 'utf8')) // nothing recorded by a refusal
    // no personal table: any model name is accepted; the record is the SHA line, then the review line
    assert.equal(mark('--review', t.review).status, 0)
    assert.equal(readFileSync(rec, 'utf8'), `${head}\nreviewed: ${head}\nreview: ${t.review}\n`)
    // the important line: exactly one, a number
    const noimp = join(t.root, 'noimp.md')
    writeFileSync(noimp, 'model: gpt-x\n')
    assert.match(mark('--review', noimp).stderr, /important: <n>/)
    writeFileSync(noimp, 'model: gpt-x\nimportant: 0\nimportant: 1\n')
    assert.equal(mark('--review', noimp).status, 1)
    // a personal table that names reviewers: the model must be one of them
    mkdirSync(join(t.dir, '.loctx'), { recursive: true })
    writeFileSync(
      join(t.dir, '.loctx', 'delegation.local.md'),
      '## Delegation\n\n| role | model | how |\n|---|---|---|\n| pl/code-reviewer | openai gpt-y | x |\n| implementer/code | claude gpt-x | x |\n',
    )
    const wrong = mark('--review', t.review)
    assert.equal(wrong.status, 1)
    assert.match(wrong.stderr, /gpt-x is not a pl\/code-reviewer/)
    const ok = join(t.root, 'ok.md')
    writeFileSync(ok, 'model: gpt-y\nimportant: 0\n')
    assert.equal(mark('--review', ok).status, 0)
    writeFileSync(ok, 'model: openai gpt-y\nimportant: 0\n')
    assert.equal(mark('--review', ok).status, 0)
    // several models in one cell: each entry counts, with its provider or without
    writeFileSync(
      join(t.dir, '.loctx', 'delegation.local.md'),
      '| pl/code-reviewer | openai model-a, openai model-b | x |\n',
    )
    for (const m of ['model-a', 'openai model-a', 'model-b', 'openai model-b']) {
      writeFileSync(ok, `model: ${m}\nimportant: 0\n`)
      assert.equal(mark('--review', ok).status, 0, m)
    }
    writeFileSync(ok, 'model: model-c\nimportant: 0\n')
    assert.equal(mark('--review', ok).status, 1)
    // every model line counts: a listed one does not cover an unlisted one; the same model twice is fine
    writeFileSync(ok, 'model: model-a\nmodel: model-c\nimportant: 0\n')
    assert.equal(mark('--review', ok).status, 1)
    writeFileSync(ok, 'model: model-c\nmodel: model-a\nimportant: 0\n')
    assert.equal(mark('--review', ok).status, 1)
    writeFileSync(ok, 'model: model-a\nmodel: openai model-a\nimportant: 0\n')
    assert.equal(mark('--review', ok).status, 0)
  } finally {
    rmSync(t.root, { recursive: true, force: true })
  }
})

test('merge: fake gh (exact args) decides the head', () => {
  const t = setup()
  try {
    const head = t.git('rev-parse', 'HEAD')
    const out = (o: object) => ({ FAKE_GH_OUT: JSON.stringify(o) })
    const view = { headRefName: 'feat/x', headRefOid: head, isCrossRepository: false }
    assert.equal(t.hook('gh pr merge 24 --merge', out(view)).status, 2) // unreviewed
    assert.equal(t.sh(t.dir, 'node', [script, '--mark', '--review', t.review]).status, 0)
    assert.equal(t.hook('gh pr merge 24 --merge', out(view)).status, 0) // reviewed
    assert.equal(t.hook('gh pr merge 24 --merge --delete-branch', out(view)).status, 0)
    assert.equal(t.hook('gh pr "merge" 24', out(view)).status, 0) // quotes tokenise to merge: normal review check
    assert.equal(t.hook("gh pr me''rge 24", out({ ...view, headRefOid: 'f'.repeat(40) })).status, 2)
    assert.equal(t.hook('gh pr merge 25 --merge', out(view)).status, 2) // fake gh only answers for 24: number is passed through
    assert.equal(t.hook('gh pr merge 24', out({ ...view, headRefOid: 'f'.repeat(40) })).status, 2) // head moved
    assert.equal(t.hook('gh pr merge 24', out({ ...view, isCrossRepository: true })).status, 2)
    for (const k of ['headRefName', 'headRefOid', 'isCrossRepository']) {
      const o: Record<string, unknown> = { ...view }
      delete o[k]
      const r = t.hook('gh pr merge 24', out(o)) // valid JSON, exit 0, one field missing
      assert.equal(r.status, 2, k)
      assert.match(r.stderr, /incomplete fields/, k)
    }
    assert.equal(t.hook('gh pr merge 24', { ...out(view), FAKE_GH_EXIT: '1' }).status, 2) // gh exits 1 with valid output
  } finally {
    rmSync(t.root, { recursive: true, force: true })
  }
})

test('--mark from a linked worktree writes to and reads from the common .loctx (retro 0.1.7)', () => {
  const t = setup(join(resolve('.'), '.loctx', 'scratch'))
  try {
    const wt = join(t.root, 'wt')
    t.git('worktree', 'add', '-q', '-b', 'feat/w', wt)
    const inWt = { ...t.env, CLAUDE_PROJECT_DIR: '' } // as in a Bash call: the checkout is found from the working directory
    const mark = (...a: string[]) => t.sh(wt, 'node', [script, '--mark', ...a], undefined, inWt)
    // the main checkout's table applies from the worktree too
    mkdirSync(join(t.dir, '.loctx'), { recursive: true })
    writeFileSync(
      join(t.dir, '.loctx', 'delegation.local.md'),
      '| pl/code-reviewer | openai gpt-y | x |\n',
    )
    assert.equal(mark('--review', t.review).status, 1) // gpt-x is not listed there
    const ok = join(t.root, 'ok.md')
    writeFileSync(ok, 'model: gpt-y\nimportant: 0\n')
    const r = mark('--review', ok)
    assert.equal(r.status, 0, r.stderr)
    const head = t.sh(wt, 'git', ['rev-parse', 'HEAD'], undefined, inWt).stdout.trim()
    // the worktree's branch, recorded in the main checkout's .loctx and not in the worktree's own
    assert.equal(
      readFileSync(recordFile(t.dir, 'feat/w'), 'utf8'),
      `${head}\nreviewed: ${head}\nreview: ${ok}\n`,
    )
    assert.throws(() => readFileSync(recordFile(wt, 'feat/w'), 'utf8'))
    // the merge check finds the mark whether its project dir is the main checkout or the worktree
    const view = {
      FAKE_GH_OUT: JSON.stringify({
        headRefName: 'feat/w',
        headRefOid: head,
        isCrossRepository: false,
      }),
    }
    assert.equal(t.hook('gh pr merge 24', view).status, 0)
    assert.equal(t.hook('gh pr merge 24', { ...view, CLAUDE_PROJECT_DIR: wt }).status, 0)
  } finally {
    rmSync(t.root, { recursive: true, force: true })
  }
})

test('review with Important open, then a proof or a re-review clears the head (reins 0.4 review skill)', () => {
  const t = setup()
  try {
    const mark = (...a: string[]) => t.sh(t.dir, 'node', [script, '--mark', ...a])
    const rec = recordFile(t.dir, 'feat/x')
    const merge = (sha: string) =>
      t.hook('gh pr merge 24', {
        FAKE_GH_OUT: JSON.stringify({
          headRefName: 'feat/x',
          headRefOid: sha,
          isCrossRepository: false,
        }),
      })
    const proof = join(t.root, 'proof.md')
    writeFileSync(proof, 'I-1 fixed\nproof: I-1 — tests/unit/a.test.ts passes (log x)\n')
    // a proof before any review is refused
    assert.match(mark('--proof', proof).stderr, /no review recorded/)
    // first review: one Important open → reviewed, not cleared
    const reviewed = t.git('rev-parse', 'HEAD')
    const open = join(t.root, 'open.md')
    writeFileSync(open, 'model: gpt-x\nimportant: 1\n')
    assert.equal(mark('--review', open).status, 0)
    assert.equal(readFileSync(rec, 'utf8'), `none\nreviewed: ${reviewed}\nreview: ${open}\n`)
    assert.equal(merge(reviewed).status, 2)
    // the fix, proven mechanically, outside the risk areas: cleared without a re-review
    const fixed = t.commit('fix')
    assert.equal(merge(fixed).status, 2)
    const noproof = join(t.root, 'noproof.md')
    writeFileSync(noproof, 'fixed it\n')
    assert.match(mark('--proof', noproof).stderr, /no `proof: \.\.\.` line/)
    const r = mark('--proof', proof)
    assert.equal(r.status, 0, r.stderr)
    assert.equal(
      readFileSync(rec, 'utf8'),
      `${fixed}\nreviewed: ${reviewed}\nreview: ${open}\nproof: ${proof}\n`,
    )
    assert.equal(merge(fixed).status, 0)
    // a later fix that touches a risk area (since the review, not since the proof) needs the changed part reviewed again
    mkdirSync(join(t.dir, 'apps/api/drizzle'), { recursive: true })
    writeFileSync(join(t.dir, 'apps/api/drizzle', '0001.sql'), 'select 1;')
    t.git('add', 'apps/api/drizzle/0001.sql')
    t.git('commit', '-q', '-m', 'migration fix')
    const risky = t.git('rev-parse', 'HEAD')
    const refused = mark('--proof', proof)
    assert.equal(refused.status, 1)
    assert.match(refused.stderr, /risk area \(apps\/api\/drizzle\/0001\.sql\)/)
    assert.equal(merge(risky).status, 2)
    // the re-review with nothing open clears it
    assert.equal(mark('--review', t.review).status, 0)
    assert.equal(merge(risky).status, 0)
    // a record of the earlier form (one SHA line) still reads as cleared at that SHA
    writeFileSync(rec, `${risky}\nreview: ${t.review}\n`)
    assert.equal(merge(risky).status, 0)
  } finally {
    rmSync(t.root, { recursive: true, force: true })
  }
})

test('--proof: a file moved out of a risk path, or with a quoted name, still counts (review 1 F-3, F-6)', () => {
  const t = setup()
  try {
    const mark = (...a: string[]) => t.sh(t.dir, 'node', [script, '--mark', ...a])
    const proof = join(t.root, 'proof.md')
    writeFileSync(proof, 'proof: I-1 — test passes\n')
    mkdirSync(join(t.dir, 'apps/api/src'), { recursive: true })
    writeFileSync(join(t.dir, 'apps/api/src', 'auth.ts'), 'export const a = 1\n'.repeat(20))
    t.git('add', 'apps/api/src/auth.ts')
    t.git('commit', '-q', '-m', 'auth')
    const open = join(t.root, 'open.md')
    writeFileSync(open, 'model: gpt-x\nimportant: 1\n')
    assert.equal(mark('--review', open).status, 0)
    t.git('mv', 'apps/api/src/auth.ts', 'apps/api/src/session-helpers.ts')
    t.git('commit', '-q', '-m', 'move')
    const moved = mark('--proof', proof)
    assert.equal(moved.status, 1)
    assert.match(moved.stderr, /risk area \(apps\/api\/src\/auth\.ts\)/)
    // a non-ASCII name under a risk folder is not hidden by git's path quoting
    assert.equal(mark('--review', open).status, 0)
    mkdirSync(join(t.dir, 'apps/api/drizzle'), { recursive: true })
    writeFileSync(join(t.dir, 'apps/api/drizzle', 'ä.sql'), 'select 1;')
    t.git('add', 'apps/api/drizzle')
    t.git('commit', '-q', '-m', 'quoted')
    assert.match(mark('--proof', proof).stderr, /risk area \(apps\/api\/drizzle\/ä\.sql\)/)
  } finally {
    rmSync(t.root, { recursive: true, force: true })
  }
})

test('--proof: a record of an earlier branch of the same name, already merged, clears nothing (review 1 F-2)', () => {
  const t = setup()
  try {
    const mark = (...a: string[]) => t.sh(t.dir, 'node', [script, '--mark', ...a])
    const proof = join(t.root, 'proof.md')
    writeFileSync(proof, 'proof: I-1 — test passes\n')
    assert.equal(mark('--review', t.review).status, 0) // the earlier feat/x, reviewed at its head
    const old = t.git('rev-parse', 'HEAD')
    t.git('branch', 'master', old) // merged: master holds the reviewed commit
    t.commit('new work on a new feat/x')
    const refused = mark('--proof', proof)
    assert.equal(refused.status, 1)
    assert.match(refused.stderr, /already on refs\/heads\/master/)
    assert.equal(readFileSync(recordFile(t.dir, 'feat/x'), 'utf8').split('\n')[0], old) // unchanged
    // the same with only origin/master
    t.git('push', '-q', 'origin', 'master')
    t.git('branch', '-D', 'master')
    t.git('fetch', '-q', 'origin')
    assert.match(mark('--proof', proof).stderr, /already on refs\/remotes\/origin\/master/)
  } finally {
    rmSync(t.root, { recursive: true, force: true })
  }
})
