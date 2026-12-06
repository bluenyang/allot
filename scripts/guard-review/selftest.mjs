import { isCandidate } from './candidate.mjs'
import { check, decide } from './check.mjs'
import { parseRecord, recordFile, reviewerModels } from './record.mjs'
import { riskFiles } from './risk.mjs'

export function selfTest() {
  let bad = 0
  const t = (label, got, want) => {
    const pass = JSON.stringify(got) === JSON.stringify(want)
    if (!pass) bad++
    console.log(`${pass ? 'ok  ' : 'FAIL'} ${label}`)
  }
  const okc = (c) => !check(c).error
  t('create ok', okc('gh pr create --head x --base master --title "a b" --draft'), true)
  t('merge ok', okc("gh pr merge 24 --merge --subject 's t'"), true)
  for (const c of [
    '/usr/bin/gh pr merge 24',
    'gh -Rother/repo pr merge 24',
    'gh pr create -Hother',
    'git push x && gh pr merge 24',
    'gh pr create --head=x',
    'gh pr create --head o:x',
    'gh pr create',
    'gh pr merge 24 --admin',
    'gh pr merge feat',
    'GH_REPO=o/r gh pr merge 24',
    'gh pr merge 24; gh pr merge 25',
    'gh pr merge "24',
  ])
    t(`block ${c}`, okc(c), false)
  t(
    'candidates',
    ['gh pr mer\\ge 24', 'gh api --raw-field=t=x repos/o/r/pulls', '"gh" "pr" "merge"'].map(
      isCandidate,
    ),
    [true, true, true],
  )
  t(
    'not candidates',
    [
      'git push -u origin x',
      'gh pr view 24',
      'gh pr checks 24',
      'gh pr edit 24 --body-file f',
      'gh pr close 22',
      'git commit -F msg.txt',
    ].map(isCandidate),
    [false, false, false, false, false, false],
  )
  const cand = (c) => isCandidate(JSON.stringify({ tool_name: 'Bash', tool_input: { command: c } }))
  t(
    'mentions are data',
    [
      'echo "gh pr merge 24" > prompt.md',
      "grep -n '^codex$' f",
      "python3 - <<'EOF'\nPR 28 merge, create notes\nEOF",
    ].map(cand),
    [false, false, false],
  )
  t(
    'command words are candidates',
    [
      'git push x && gh pr merge 24',
      'sh -c "gh pr merge 24"',
      'env GH_REPO=o/r gh pr create --head b',
      "gh pr $'\\155erge' 24",
    ].map(cand),
    [true, true, true, true],
  )
  t(
    'equal allows',
    decide({ command: 'gh pr merge 1', branch: 'b', headSha: 'aaa', recorded: 'aaa' }),
    null,
  )
  t(
    'create needs no mark',
    decide({ command: 'gh pr create --head b', branch: 'b', headSha: 'bbb', recorded: null }),
    null,
  )
  t(
    'risk paths',
    riskFiles([
      'apps/api/drizzle/0001.sql',
      'src/pages/A.vue',
      'apps/api/src/auth.ts',
      'packages/core/src/calc.ts',
      'packages/core/src/spending/rounds.ts',
      'apps/api/src/ops/apply.ts',
      'apps/api/src/admin-routes/users.ts',
      'docs/x.md',
    ]),
    [
      'apps/api/drizzle/0001.sql',
      'apps/api/src/auth.ts',
      'packages/core/src/calc.ts',
      'packages/core/src/spending/rounds.ts',
      'apps/api/src/ops/apply.ts',
      'apps/api/src/admin-routes/users.ts',
    ],
  )
  t(
    'risk paths, review 1 F-4/F-5',
    riskFiles([
      'apps/api/src/app.ts',
      'apps/api/src/mcp/index.ts',
      'apps/api/src/mcp/guard.ts',
      'apps/api/src/mcp/limiter.ts',
      'apps/api/src/routes.ts',
      'apps/api/src/docs.ts',
      'package.json',
      'apps/api/package.json',
      'packages/core/package.json',
      'pnpm-lock.yaml',
      'src/pages/B.vue',
    ]),
    [
      'apps/api/src/app.ts',
      'apps/api/src/mcp/index.ts',
      'apps/api/src/mcp/guard.ts',
      'apps/api/src/mcp/limiter.ts',
      'apps/api/src/routes.ts',
      'package.json',
      'apps/api/package.json',
      'packages/core/package.json',
      'pnpm-lock.yaml',
    ],
  )
  t('old record', parseRecord('abc\nreview: r.md\n'), {
    cleared: 'abc',
    reviewed: 'abc',
    review: 'r.md',
    proof: null,
  })
  t('open record', parseRecord('none\nreviewed: abc\nreview: r.md\n').cleared, null)
  t(
    'different blocks',
    decide({ command: 'gh pr merge 1', branch: 'b', headSha: 'bbb', recorded: 'aaa' }) !== null,
    true,
  )
  t(
    'reviewer models',
    reviewerModels(
      '| pl/code-reviewer | openai gpt-x | c |\n| implementer/code | claude y | c |\n| pl/doc-reviewer | claude z | c |',
    ),
    ['openai gpt-x', 'gpt-x', 'claude z', 'z'],
  )
  t(
    'several models in one cell',
    reviewerModels('| pl/code-reviewer | openai model-a, openai model-b | c |'),
    ['openai model-a', 'model-a', 'openai model-b', 'model-b'],
  )
  t('collision-free path', recordFile('/p', 'feat/a') !== recordFile('/p', 'feat__a'), true)
  console.log(bad ? `${bad} FAILED` : 'all ok')
  process.exit(bad ? 1 : 0)
}
