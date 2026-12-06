import { readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { PH, parseShell } from '../shell-words.mjs'
import { globMatches, searchArgs } from './search-args.mjs'

const SKIP_DIRS = new Set(['node_modules', '.git'])
const MAX_WALK = 20000

/** Base names of the `.env*` files under `path` (a folder), or null when the walk is cut short. */
function envFilesUnder(path) {
  const found = new Set()
  const stack = [path]
  let seen = 0
  while (stack.length) {
    const dir = stack.pop()
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      continue
    }
    for (const e of entries) {
      if (++seen > MAX_WALK) return null
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name)) stack.push(join(dir, e.name))
      } else if (e.name.startsWith('.env')) found.add(e.name)
    }
  }
  return [...found]
}

/** The reason a recursive grep or rg over folders holding env files is refused, or null. */
export function recursiveSearch(raw, cwd) {
  for (const seg of parseShell(raw)) {
    const s = searchArgs(seg.words)
    if (!s) continue
    for (const p of s.paths) {
      const hint = `Exclude env files (grep --exclude='.env*', rg -g '!.env*') or name the folders without them.`
      if (p.includes(PH))
        return `A recursive search over a path only known at run time (${p.replaceAll(PH, '$')}) could read an env file. ${hint}`
      // a path the shell expands (glob, braces, ~) is not the word seen here (retro review T-1): refused unless env files are excluded
      if (/[*?[{]/.test(p) || p.startsWith('~')) {
        if (
          s.excludes.some((g) => ['.env', '.env.example', '.env.x'].every((n) => globMatches(g, n)))
        )
          continue
        return `A recursive search over ${p} (the shell expands it) could read an env file. ${hint}`
      }
      const abs = resolve(cwd, p)
      let st
      try {
        st = statSync(abs)
      } catch {
        continue
      }
      if (!st.isDirectory()) continue
      const names = envFilesUnder(abs)
      if (names === null) {
        if (
          s.excludes.some((g) => ['.env', '.env.example', '.env.x'].every((n) => globMatches(g, n)))
        )
          continue
        return `A recursive search over ${p} (too large to scan for env files) could read one. ${hint}`
      }
      const read = names.filter(
        (n) =>
          !s.excludes.some((g) => globMatches(g, n)) &&
          (s.includes.length === 0 || s.includes.some((g) => globMatches(g, n))),
      )
      if (read.length)
        return `A recursive search over ${p} would read ${read.join(', ')} (AGENTS.md Red lines, C4). ${hint}`
    }
  }
  return null
}
