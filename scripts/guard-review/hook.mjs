import { execFileSync } from 'node:child_process'

import { isCandidate } from './candidate.mjs'
import { check, decide } from './check.mjs'
import { git, projectDir, readRecord } from './record.mjs'
import { FORMS } from './text-rules.mjs'

function resolveHead(dir, p) {
  const ghBin = process.env.GUARD_REVIEW_GH || 'gh'
  if (p.kind === 'create') {
    const branch = p.head
    const line = git(dir, 'ls-remote', 'origin', `refs/heads/${branch}`).split('\n')[0]
    const remote = line ? line.split(/\s+/)[0] : ''
    if (!remote) throw new Error(`branch ${branch} is not on origin; push the branch first`)
    let local = null
    try {
      local = git(dir, 'rev-parse', '--verify', `refs/heads/${branch}^{commit}`)
    } catch {
      /* no local branch */
    }
    if (!local) throw new Error(`no local branch ${branch}`)
    if (local !== remote)
      throw new Error(
        `local ${branch} (${local}) differs from origin (${remote}); push the branch first`,
      )
    return { branch, headSha: remote }
  }
  const out = execFileSync(
    ghBin,
    ['pr', 'view', ...(p.arg ? [p.arg] : []), '--json', 'headRefName,headRefOid,isCrossRepository'],
    { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  )
  const j = JSON.parse(out)
  if (!j.headRefName || !j.headRefOid || typeof j.isCrossRepository !== 'boolean')
    throw new Error('gh pr view returned incomplete fields')
  if (j.isCrossRepository)
    throw new Error('the pull request comes from a fork; review and merge it by hand')
  return { branch: j.headRefName, headSha: j.headRefOid }
}

export function hook() {
  let input = ''
  process.stdin.on('data', (d) => {
    input += d
  })
  const handle = () => {
    const block = (why) => {
      console.error(`guard-review: ${why}`)
      process.exit(2)
    }
    // A non-candidate cannot contain a PR operation, so unreadable or command-less input that is not a
    // candidate is allowed: blocking every call on a format change would stop all work. A Bash call
    // without a string command is the one input-contract failure that is refused.
    let parsed
    try {
      parsed = JSON.parse(input)
    } catch {
      /* not JSON */
    }
    const command = parsed?.tool_input?.command
    if (parsed?.tool_name === 'Bash' && typeof command !== 'string')
      block('hook input without a command (tool_name Bash); refusing')
    if (!isCandidate(input)) process.exit(0)
    if (typeof command !== 'string')
      block(
        `unreadable hook input that looks like a PR command; refusing. Allowed forms:\n  ${FORMS}`,
      )
    const p = check(command)
    if (p.error) block(p.error)
    let dir, branch, headSha
    try {
      dir = projectDir()
      ;({ branch, headSha } = resolveHead(dir, p))
    } catch (e) {
      block(
        `cannot resolve the branch head for \`gh pr ${p.kind}\` (${
          String(e.stderr || e.message)
            .trim()
            .split('\n')[0]
        }); refusing.`,
      )
    }
    const why = decide({ command, branch, headSha, recorded: readRecord(dir, branch) })
    if (why) block(why)
    process.exit(0)
  }
  // fail closed: a parser error, a size or nesting limit, or any other failure refuses the call
  process.stdin.on('end', () => {
    try {
      handle()
    } catch (e) {
      console.error(
        `guard-review: failed closed (${String(e?.message ?? e).split('\n')[0]}); refusing. Allowed forms:\n  ${FORMS}`,
      )
      process.exit(2)
    }
  })
}
