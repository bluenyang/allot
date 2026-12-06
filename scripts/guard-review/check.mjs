import { FORMS } from './text-rules.mjs'

/** Small POSIX-shell-word tokenizer. Returns an array of words, or null (unbalanced/unsupported). */
export function tokenize(cmd) {
  if (/[;&|\n\r`<>$]/.test(cmd)) return null
  const out = []
  let cur = ''
  let inTok = false
  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i]
    if (c === "'") {
      const j = cmd.indexOf("'", i + 1)
      if (j < 0) return null
      cur += cmd.slice(i + 1, j)
      inTok = true
      i = j
    } else if (c === '"') {
      inTok = true
      let j = i + 1
      for (; j < cmd.length && cmd[j] !== '"'; j++) {
        if (cmd[j] === '\\' && '"\\$`'.includes(cmd[j + 1] ?? '')) j++
        cur += cmd[j]
      }
      if (j >= cmd.length) return null
      i = j
    } else if (c === '\\') {
      if (i + 1 >= cmd.length) return null
      cur += cmd[++i]
      inTok = true
    } else if (c === ' ' || c === '\t') {
      if (inTok) {
        out.push(cur)
        cur = ''
        inTok = false
      }
    } else {
      cur += c
      inTok = true
    }
  }
  if (inTok) out.push(cur)
  return out
}

/** Checks a candidate command against the allowed forms: { kind, arg, head } or { error }. */
export function check(command) {
  const bad = (why) => ({ error: `${why}. Allowed forms:\n  ${FORMS}` })
  const w = tokenize(String(command ?? ''))
  if (!w) return bad('unbalanced quote or unsupported shell construct in a PR command')
  if (w[0] !== 'gh' || w[1] !== 'pr' || (w[2] !== 'create' && w[2] !== 'merge'))
    return bad(`not an allowed PR command (${w.slice(0, 3).join(' ')} ...)`)
  const kind = w[2]
  const rest = w.slice(3)
  let arg = null
  let head = null
  const seen = new Set()
  const bare = kind === 'create' ? ['--draft'] : ['--merge', '--delete-branch']
  const valued =
    kind === 'create'
      ? ['--base', '--head', '--title', '--body-file']
      : ['--subject', '--body', '--body-file']
  let i = 0
  if (kind === 'merge') {
    if (!/^\d+$/.test(rest[0] ?? '')) return bad('gh pr merge needs a plain PR number first')
    arg = rest[i++]
  }
  for (; i < rest.length; i++) {
    const f = rest[i]
    if (seen.has(f)) return bad(`repeated flag ${f}`)
    seen.add(f)
    if (bare.includes(f)) continue
    if (!valued.includes(f)) return bad(`flag or argument not allowed: ${f}`)
    const v = rest[++i]
    if (v === undefined || v === '') return bad(`${f} needs a value`)
    if (f === '--head') {
      if (!/^[A-Za-z0-9._/-]+$/.test(v))
        return bad(`--head must be a plain branch name of this repository (got ${v})`)
      head = v
    }
  }
  if (kind === 'create' && !head) return bad('--head is required')
  return { kind, arg, head }
}

/** Returns the reason a PR command is refused, or null. `recorded` is the cleared head (null when none). */
export function decide({ command, branch, headSha, recorded }) {
  const c = check(command)
  if (c.error) return c.error
  if (c.kind === 'create') return null
  if (recorded && recorded === headSha) return null
  const fix = recorded
    ? `the commits ${recorded.slice(0, 12)}..${String(headSha).slice(0, 12)} are not cleared: Important fixes proven mechanically → \`pnpm review:mark --proof <file>\`; otherwise review the changed part → \`pnpm review:mark --review <file>\``
    : `run the first review and handle its Important findings, then \`pnpm review:mark --review <file>\` (or \`--proof <file>\` after proven fixes)`
  return `branch ${branch} is not cleared for merge: cleared ${recorded ? recorded : 'none'}, head ${headSha}. ${fix}`
}
