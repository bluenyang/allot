import assert from 'node:assert/strict'
import { test } from 'node:test'

// @ts-expect-error plain .mjs without types
import { check, isCandidate, tokenize, decide, recordFile } from '../../scripts/guard-review.mjs'
// @ts-expect-error plain .mjs without types
import { parseShell } from '../../scripts/shell-words.mjs'
import { asInput } from './guard-review-setup'

test('parseShell: each word says whether its first character was quoted or escaped', () => {
  const [seg] = parseShell(`git fetch . "<" x 2>/dev/null \\< 'a'b c"d" <"/dev/null" 2>'f'`)
  assert.deepEqual(seg.words, [
    'git',
    'fetch',
    '.',
    '<',
    'x',
    '2>/dev/null',
    '<',
    'ab',
    'cd',
    '</dev/null',
    '2>f',
  ])
  assert.deepEqual(seg.quoted, [
    false,
    false,
    false,
    true,
    false,
    false,
    true,
    true,
    false,
    false,
    false,
  ])
  // an unquoted < or > ends the word before it, but not a descriptor number or the operator itself
  assert.deepEqual(parseShell(`x o/r> v ''>f .<g 2>>e 2>&1 &>/dev/null a>>b`)[0].words, [
    'x',
    'o/r',
    '>',
    'v',
    '',
    '>f',
    '.',
    '<g',
    '2>>e',
    '2>&1',
    '&>/dev/null',
    'a',
    '>>b',
  ])
})

test('check: canonical forms pass', () => {
  assert.deepEqual(check('gh pr create --base master --head x --title "a b" --draft'), {
    kind: 'create',
    arg: null,
    head: 'x',
  })
  assert.deepEqual(check("gh  pr   merge 24 --merge --subject 's t' --delete-branch"), {
    kind: 'merge',
    arg: '24',
    head: null,
  })
  assert.equal(check('gh pr mer\\ge 24').kind, 'merge') // the shell runs merge, so it is checked as merge
})
test('check: every other form is an error that names the allowed forms', () => {
  for (const c of [
    '/usr/bin/gh pr merge 24',
    'gh -R other/repo pr merge 24',
    'gh -Rother/repo pr merge 24',
    'gh pr merge 24 -R other/repo',
    'GH_REPO=o/r gh pr merge 24',
    'GH_HOST=h gh pr create --head x',
    'gh pr create -Hother',
    'gh pr create -H other',
    'gh pr create --head=x',
    'gh pr create --head owner:x',
    'gh pr create',
    'gh pr create --head x --fill',
    'gh pr create --head x --head y',
    'git push x && gh pr merge 24',
    'gh pr merge 24; gh pr merge 25',
    'gh pr merge 24\ngh pr merge 25',
    'gh pr merge 24 | cat',
    'cd /e && gh pr merge 24',
    'gh pr merge $(echo 24)',
    'gh pr merge 24 `x`',
    'gh pr merge 24 > f',
    'gh pr merge "24',
    "gh pr merge '24",
    'gh pr merge feat/a',
    'gh pr merge',
    'gh pr merge 24 --admin',
    'gh pr merge 24 --subject',
    'gh pr merge https://x/pull/24',
    'gh api --raw-field=title=x repos/o/r/pulls',
    'gh api -X PUT repos/o/r/pulls/24/merge',
    'gh pr create \\\n --head x',
  ]) {
    const r = check(c)
    assert.ok(r.error?.includes('Allowed forms'), c)
  }
})
test('isCandidate: raw text, quotes and backslashes removed', () => {
  for (const c of [
    'gh pr mer\\ge 24',
    'gh api --raw-field=t=x repos/o/r/pulls',
    '"gh" "pr" "merge"',
    '{"tool_input":{"command":"gh pr merge 24"}',
  ])
    assert.equal(isCandidate(c), true, c)
  for (const c of [
    'git push -u origin x',
    'gh pr view 24',
    'gh pr checks 24',
    'gh pr edit 24 --body-file f',
    'gh pr close 22',
    'git commit -F msg.txt',
    'echo hi',
    '{}',
    'not json',
  ])
    assert.equal(isCandidate(c), false, c)
})
test('isCandidate: shell-quoting variants of merge and unknown gh pr subcommands', () => {
  for (const c of [
    "gh $'pr' view 24",
    "gh $'\\x70r' view 24",
    "gh pr $'\\155erge' 24",
    "gh pr $'\\x6derge' 24",
    'gh pr ${x}ge 24',
    "gh pr me''rge 24",
    'gh pr $(echo merge) 24',
    'gh pr "merge" 24',
    'gh pr $"merge" 24',
  ])
    for (const raw of [c, JSON.stringify({ tool_name: 'Bash', tool_input: { command: c } })])
      assert.equal(isCandidate(raw), true, raw)
  for (const c of [
    'git push -u origin x',
    'gh pr view 24',
    'gh pr checks 24',
    'gh pr edit 24 --body-file f',
    'gh pr close 22',
    'gh pr comment 24 --body-file f',
    'gh pr list',
    'git commit -F msg.txt',
    "printf '%s\\n' x",
  ])
    for (const raw of [c, JSON.stringify({ tool_name: 'Bash', tool_input: { command: c } })])
      assert.equal(isCandidate(raw), false, raw)
})
test('check: quoting variants never pass as an allowed form', () => {
  for (const c of [
    "gh pr $'\\155erge' 24",
    "gh pr $'\\x6derge' 24",
    'gh pr ${x}ge 24',
    'gh pr $(echo merge) 24',
  ])
    assert.ok(check(c).error, c)
  assert.equal(check("gh pr me''rge 24").kind, 'merge') // the shell runs merge: goes through the review check
  assert.equal(check('gh pr "merge" 24').kind, 'merge')
})

test('isCandidate: command words are found behind separators, wrappers, substitutions and shells', () => {
  for (const c of [
    'git push x && gh pr merge 24',
    'echo x; gh pr create --head x',
    'echo x | gh pr merge 24',
    'echo x\ngh pr merge 24',
    '(gh pr merge 24)',
    'if true; then gh pr merge 24; fi',
    'for n in 1 2; do gh pr merge $n; done',
    'x=1 gh pr merge 24',
    '/usr/bin/gh pr merge 24',
    'env GH_REPO=o/r gh pr merge 24',
    'command gh pr merge 24',
    'sudo -u x gh pr create --head b',
    'xargs -I{} gh pr merge {}',
    'timeout 5 gh pr merge 24',
    'gh -R o/r pr merge 24',
    'gh --repo o/r pr create --head b',
    'gh pr -R o/r merge 24',
    'sh -c "gh pr merge 24"',
    "bash -c 'git push x && gh pr merge 24'",
    'eval "gh pr merge 24"',
    'eval gh pr merge 24',
    'env bash -c "gh pr merge 24"',
    "bash <<'EOF'\ngh pr merge 24\nEOF",
    'bash <<< "gh pr merge 24"',
    'cat <<EOF\n$(gh pr merge 24)\nEOF',
    'echo "$(gh pr merge 24)"',
    'echo `gh pr merge 24`',
    'echo "${x:-$(gh pr create --head b)}"',
    'gh pr review 24',
    'gh pr update-branch 24',
    'gh api -X PUT repos/o/r/pulls/24/merge',
    'gh api repos/o/r/pulls',
    'gh api repos/o/r/pulls/24/merge -X PUT',
    'gh pr ${x}ge 24',
    'gh pr $(echo merge) 24',
    "gh pr $'\\155erge' 24",
    'gh $x pr merge 24',
    '"gh" "pr" "merge" 24',
    'gh\npr\nmerge 24',
    'g\\\nh pr merge 24',
  ])
    assert.equal(isCandidate(asInput(c)), true, c)
})
test('isCandidate: launchers, redirections and wrappers are scanned, not treated as data (review of 0.1.4 guards)', () => {
  for (const c of [
    '2>/dev/null gh pr merge 1',
    '2> /dev/null gh pr merge 1',
    '>/dev/null 2>&1 gh pr merge 1',
    '< /dev/null gh pr create --head b',
    '>&2 gh pr merge 1',
    'find . -exec gh pr merge 1 \\;',
    'find . -name x -exec gh pr create --head b {} +',
    'pnpm exec gh pr merge 1',
    'npx gh pr merge 1',
    "script -qc 'gh pr merge 1' /dev/null",
    "git -c alias.x='!gh pr merge 1' x",
    'git -c alias.x="!gh pr merge 1" x',
    `python3 -c 'import os; os.system("gh pr merge 1")'`,
    'node -e \'require("child_process").execSync("gh pr merge 1")\'',
    'perl -e \'system("gh pr merge 1")\'',
    'ruby -e \'system("gh pr merge 1")\'',
    "python3 - <<'EOF'\nimport os\nos.system('gh pr merge 1')\nEOF",
    "node <<'EOF'\nrequire('child_process').execSync('gh pr merge 1')\nEOF",
    'sudo -u root gh pr merge 1',
    'env -u X gh pr merge 1',
    'env -i PATH=/usr/bin gh pr merge 1',
    'xargs -I X gh pr merge X',
    'timeout 5 gh pr merge 1',
    'nice -n 5 gh pr merge 1',
    'ssh host gh pr merge 1',
    'docker exec c gh pr merge 1',
    'watch -n1 gh pr merge 1',
    'time gh pr merge 1',
    'nohup gh pr merge 1 &',
    'echo x | sh -c "gh pr merge 1"',
    'bash -lc "gh pr merge 1"',
    'zsh -c "gh pr create --head b"',
    'source <(echo "gh pr merge 1")',
    'echo "gh pr merge 1" | sh',
    'printf "gh pr merge 1\\n" | bash -s',
    'cat <<EOF | sh\ngh pr merge 1\nEOF',
    'echo "gh pr merge 1" | python3',
    'echo ok && echo "$(gh pr merge 1)"',
    'printf x > f; gh pr merge 1',
  ])
    assert.equal(isCandidate(asInput(c)), true, c)
})
test('isCandidate: codex exec is an executor, not data; malformed input is refused (third review)', () => {
  for (const c of [
    "printf '%s\\n' 'Run gh pr merge 1' > prompt.md; codex exec - < prompt.md",
    "codex exec -- 'Run gh pr merge 1' < prompt.md",
    "printf 'Run gh pr merge 1' > prompt.md; codex exec --sandbox danger-full-access - < prompt.md",
    'codex exec "gh pr create --head b"',
    'echo "unterminated',
    "echo 'unterminated",
    'echo $(unterminated',
    'echo `unterminated',
    'echo ${unterminated',
    "echo $'unterminated",
  ])
    assert.equal(isCandidate(asInput(c)), true, c)
  for (const c of ['echo "unterminated', "echo 'x", 'echo $(x', 'echo ${x'])
    assert.ok(check(c).error, c) // so the hook exits 2
})
test('isCandidate: data that flows into an executor, or a data command with an execution context, is scanned (second review)', () => {
  for (const c of [
    "echo 'gh pr merge 1' | awk '{system($0)}'",
    'echo gh pr | xargs -I{} {} merge 1',
    "printf 'gh pr merge 1' | tee f; chmod +x f; ./f",
    "echo 'gh pr merge 1' > f; env sh f",
    "echo 'gh pr merge 1' > f; sudo -u root sh f",
    "echo 'gh pr merge 1' | xargs -I{} sh -c {}",
    "echo 'gh pr merge 1' | xargs sh",
    "printf 'gh pr merge 1' > x; rg --pre sh x f",
    "GIT_EDITOR='gh pr merge 1' git commit",
    "GIT_SEQUENCE_EDITOR='gh pr merge 1' git commit -m x",
    "PAGER='gh pr merge 1' git commit -m x",
    "GH_EDITOR='gh pr merge 1' gh pr edit 1",
    "GH_BROWSER='gh pr merge 1' gh pr view 1 --web",
    "GH_PAGER='gh pr merge 1' gh pr view 1",
    "GIT_EDITOR='gh pr merge 1' git commit -m x",
    'echo "gh pr merge 1" | bash',
    'echo "gh pr merge 1" | sh',
    'echo "gh pr merge 1" | perl -e \'system(<>)\'',
    "echo 'gh pr merge 1' > f; env bash f",
    'echo "gh pr merge 1" > f; bash f',
    'echo x; (echo "gh pr merge 1")',
    'echo "gh pr merge 1" &',
    'echo "gh pr merge 1" |& sh',
    'git commit -c HEAD -m "gh pr merge 1"',
    'git -c core.editor="gh pr merge 1" commit -m x',
    'git commit --template "gh pr merge 1" -m x',
    'gh pr view 1 --web "gh pr merge 1"',
    'gh pr edit 1 -F f "gh pr merge 1"',
    'cat -x "gh pr merge 1"',
    'echo "gh pr merge 1" && rg -z --pre sh x f',
  ])
    assert.equal(isCandidate(asInput(c)), true, c)
})
test('isCandidate: bodies that may run, and real PR commands around a body, are still candidates', () => {
  for (const c of [
    "python3 - <<'EOF'\nx = 'gh pr merge 24'\n", // never terminated: the body runs to the end of the text
    'cat <<EOF\n$(gh pr merge 24)\nEOF', // unquoted: the substitution runs
    'cat <<EOF\n`gh pr merge 24`\nEOF',
    "cat > f <<'EOF'\necho hi\nEOF\ngh pr merge 24",
    "gh pr merge 24 && cat > f <<'EOF'\necho hi\nEOF",
    "cat > f <<'EOF' && gh pr create --head x\necho hi\nEOF",
    "cat > f <<'EOF'\ngh pr merge 24\nEOF\nsh f",
    "cat > f <<'EOF'\ngh pr merge 24\nEOF\n./f",
    "cat > f <<'EOF'\ngh pr merge 24\nEOF\npython3 f",
    "cat <<'EOF' | sh\ngh pr merge 24\nEOF",
    "bash <<'EOF'\ngh pr merge 24\nEOF",
    "python3 - <<'EOF'\nimport subprocess\nsubprocess.run('gh pr merge 24', shell=True)\nEOF",
    "python3 - <<'EOF'\nx = 'gh pr create'\nEOF\npython3 - <<'EOF'\nimport os\nos.system('gh pr merge 1')\nEOF",
    "python3 - <<EOF\nx = '$(gh pr merge 1)'\nEOF",
  ])
    assert.equal(isCandidate(asInput(c)), true, c)
})
test('isCandidate: fails closed on input the parser cannot take', () => {
  const deep = '$('.repeat(20000) + 'gh pr merge 1' + ')'.repeat(20000)
  assert.equal(isCandidate(asInput(deep)), true)
  assert.equal(isCandidate(asInput('echo ' + 'x '.repeat(60000))), true) // over the size limit
})
test('check: a refused-by-form command stays refused when a harmless mention precedes it', () => {
  assert.ok(check('echo "gh pr view" && gh pr merge 24').error)
})
test('tokenize: quotes and escapes', () => {
  assert.deepEqual(tokenize(`a 'b c' "d \\" e" f\\ g ''`), ['a', 'b c', 'd " e', 'f g', ''])
  assert.equal(tokenize('a "b'), null)
  assert.equal(tokenize('a && b'), null)
})
test('decide: no record blocks, equal allows, different names the range', () => {
  const command = 'gh pr merge 1'
  assert.match(decide({ command, branch: 'b', headSha: 'aaa', recorded: null }), /cleared none/)
  assert.equal(decide({ command, branch: 'b', headSha: 'aaa', recorded: 'aaa' }), null)
  assert.match(decide({ command, branch: 'b', headSha: 'bbb', recorded: 'aaa' }), /aaa\.\.bbb/)
  assert.match(
    decide({ command: 'gh -R o/r pr merge 1', branch: 'b', headSha: 'a', recorded: 'a' }),
    /Allowed forms/,
  )
})
test('recordFile: feat/a and feat__a do not collide', () => {
  assert.notEqual(recordFile('/p', 'feat/a'), recordFile('/p', 'feat__a'))
})
