import { ASSIGN } from './compose.mjs'

// Recursive searches (audit rc.3 F-4, retro 0.1.7): `grep -r x docker/` reads docker/.env.example
// although the command names no env file. A recursive grep or an rg over a folder that holds `.env*`
// files is refused unless every such file is left out by an --exclude (grep) or a `!` glob (rg),
// or is outside every --include / positive glob.
const GREP_VALUE_SHORT = new Set('efmABCdD')
const GREP_VALUE_LONG = new Set([
  'regexp',
  'file',
  'max-count',
  'after-context',
  'before-context',
  'context',
  'include',
  'exclude',
  'exclude-dir',
  'exclude-from',
  'directories',
  'devices',
  'label',
  'binary-files',
  'group-separator',
])
const RG_VALUE_SHORT = new Set('efgtTmABCMjErd')
const RG_VALUE_LONG = new Set([
  'regexp',
  'file',
  'glob',
  'iglob',
  'type',
  'type-not',
  'type-add',
  'type-clear',
  'max-count',
  'after-context',
  'before-context',
  'context',
  'max-columns',
  'threads',
  'encoding',
  'replace',
  'max-depth',
  'max-filesize',
  'ignore-file',
  'pre',
  'pre-glob',
  'sort',
  'sortr',
  'path-separator',
  'colors',
  'context-separator',
  'field-match-separator',
  'field-context-separator',
  'dfa-size-limit',
  'regex-size-limit',
])

/** A shell glob (*, ?, [..]) as a RegExp over a file's base name. */
function globRe(glob) {
  let re = ''
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]
    if (c === '*') re += '[^/]*'
    else if (c === '?') re += '[^/]'
    else if (c === '[') {
      const j = glob.indexOf(']', i + 2)
      if (j < 0) {
        re += '\\['
        continue
      }
      re += `[${glob
        .slice(i + 1, j)
        .replace(/^!/, '^')
        .replace(/\\/g, '\\\\')}]`
      i = j
    } else re += c.replace(/[.+^${}()|\\/]/g, '\\$&')
  }
  return new RegExp(`^${re}$`)
}
export const globMatches = (glob, name) => {
  try {
    return globRe(glob.split('/').pop() || glob).test(name)
  } catch {
    return false
  }
}

/** Reads the words of a grep or rg command: { recursive, paths, includes, excludes }, or null when it is neither. */
export function searchArgs(words) {
  let k = 0
  while (k < words.length && ASSIGN.test(words[k])) k++
  const prog = String(words[k] ?? '')
    .split('/')
    .pop()
  const isRg = prog === 'rg'
  if (!isRg && !['grep', 'egrep', 'fgrep'].includes(prog)) return null
  const shortV = isRg ? RG_VALUE_SHORT : GREP_VALUE_SHORT
  const longV = isRg ? RG_VALUE_LONG : GREP_VALUE_LONG
  // rg walks folders but skips dotfiles (.env*) unless told to read hidden files: --hidden, -. or -u twice (retro review T-4)
  let recursive = false
  let rgHidden = false
  let rgU = 0
  let patternGiven = false
  const positional = []
  const includes = []
  const excludes = []
  const option = (name, value) => {
    if (name === 'e' || name === 'f' || name === 'regexp' || name === 'file') patternGiven = true
    if (!isRg && name === 'include') includes.push(value)
    if (!isRg && name === 'exclude') excludes.push(value)
    if (!isRg && (name === 'd' || name === 'directories') && value === 'recurse') recursive = true
    if (isRg && (name === 'g' || name === 'glob' || name === 'iglob'))
      (value.startsWith('!') ? excludes : includes).push(value.replace(/^!/, ''))
  }
  const rest = words.slice(k + 1)
  for (let i = 0; i < rest.length; i++) {
    const w = rest[i]
    if (w === '--') {
      positional.push(...rest.slice(i + 1))
      break
    }
    if (w.startsWith('--')) {
      const eq = w.indexOf('=')
      const name = w.slice(2, eq < 0 ? undefined : eq)
      if (!isRg && (name === 'recursive' || name === 'dereference-recursive')) recursive = true
      if (isRg && name === 'hidden') rgHidden = true
      if (isRg && name === 'no-hidden') rgHidden = false
      if (eq >= 0) option(name, w.slice(eq + 1))
      else if (longV.has(name)) option(name, rest[++i] ?? '')
      continue
    }
    if (w.startsWith('-') && w.length > 1) {
      for (let j = 1; j < w.length; j++) {
        const c = w[j]
        if (!isRg && (c === 'r' || c === 'R')) recursive = true
        if (isRg && c === '.') rgHidden = true
        if (isRg && c === 'u') rgU++
        if (shortV.has(c)) {
          option(c, j + 1 < w.length ? w.slice(j + 1) : (rest[++i] ?? ''))
          break
        }
      }
      continue
    }
    positional.push(w)
  }
  if (isRg) recursive = rgHidden || rgU >= 2
  if (!recursive) return null
  const paths = positional.slice(patternGiven ? 0 : 1) // without -e/-f the first word is the pattern
  return { paths: paths.length ? paths : ['.'], includes, excludes }
}
