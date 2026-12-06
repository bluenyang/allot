import { PH, parseShell } from '../shell-words.mjs'
import {
  DATA_PROGS,
  GH_BANNED,
  GIT_COMMIT_BARE,
  GIT_COMMIT_VALUED,
  GIT_OPTS,
  PLAIN_OPTIONS,
} from './plain-options.mjs'
import { fdless, GIT_FILE, REDIR_ONLY, stripRedirs, writesFile } from './redirs.mjs'
import { SAFE_PR } from './text-rules.mjs'

const GH_VALUE_FLAGS = new Set(['-R', '--repo', '-H', '--hostname'])

/** `gh` words (after gh): a subcommand that only reads or edits, never creates or merges. */
function ghSafe(rest) {
  // Before a subcommand name only -R/--repo/-H/--hostname with their value: gh takes the word after any other flag
  // (-t, --subject, ...) as that flag's value and the next word as the subcommand (review 5 G-1).
  const nextNonFlag = (from) => {
    let j = from
    while (j < rest.length) {
      if (GH_VALUE_FLAGS.has(rest[j])) {
        j += 2
        continue
      }
      if (/^--(?:repo|hostname)=/.test(rest[j])) {
        j++
        continue
      }
      if (rest[j].startsWith('-')) return -1
      return j
    }
    return -1
  }
  if (rest.some((x) => GH_BANNED.has(x) || /^--(?:web|body-file|editor)=/.test(x))) return false
  const a = nextNonFlag(0)
  if (a < 0 || rest[a].includes(PH)) return false
  if (rest[a] === 'run' || rest[a] === 'issue') return true
  if (rest[a] !== 'pr') return false
  const b = nextNonFlag(a + 1)
  return b >= 0 && !rest[b].includes(PH) && SAFE_PR.has(rest[b])
}

/** A plain data command: no env assignment, no wrapper, no option outside the small lists. */
function isPlainData(seg) {
  const { args, argq } = stripRedirs(seg.words, seg.quoted)
  if (args.length === 0 || args[0].includes(PH)) return false
  const prog = args[0]
  const rest = args.slice(1)
  // git and gh read their words as a subcommand: a here-string, or a standalone redirection operator before anything
  // but /dev/null or a descriptor, is not plain for them (review 3 H-1)
  if (
    (prog === 'git' || prog === 'gh') &&
    seg.words.some(
      (w, i) =>
        w.includes('<<<') ||
        (!seg.quoted[i] &&
          REDIR_ONLY.test(fdless(w)) &&
          !/^(?:\/dev\/null|\d+-?|-)$/.test(seg.words[i + 1] ?? '')),
    )
  )
    return false
  // a word whose value the shell computes ($x, $(..), $_, brace expansion {a,b} or {a..b}) can turn into an option
  // of a program that reads options as commands; `stash@{0}` has no comma (review 4 F-3)
  if (
    ['git', 'gh', 'sort', 'uniq'].includes(prog) &&
    rest.some((w) => w.includes(PH) || /\{[^{}]*(?:,|\.\.)[^{}]*\}/.test(w))
  )
    return false
  // a glob that starts a word (*, ?, [ unquoted) can expand to a file named like an option (`--upload-pack=...`);
  // for git, words after the subcommand's `--` are paths (but pull hands them to fetch) — review 5 G-3; a `--` that is
  // the value of -C, before the subcommand, ends nothing (review 6 H-2)
  if (['git', 'gh', 'sort', 'uniq'].includes(prog)) {
    let end = args.length
    if (prog === 'git') {
      let k = 1
      for (;;) {
        if (args[k] === '-C' && args[k + 1] !== undefined) k += 2
        else if (args[k] === '--no-pager') k++
        else break
      }
      const d = args[k] === 'pull' ? -1 : args.indexOf('--', k + 1)
      if (d >= 0) end = d
    }
    if (args.slice(0, end).some((w, i) => !argq[i] && /^[*?[]/.test(w))) return false
  }
  if (PLAIN_OPTIONS[prog]) {
    return rest.every((x) => !x.startsWith('-') || x === '-' || PLAIN_OPTIONS[prog].test(x))
  }
  if (DATA_PROGS.has(prog)) return true
  // uniq writes its second operand: one operand at most, and only the listed options (review 2 G-2)
  if (prog === 'uniq') {
    let operands = 0
    for (let i = 0; i < rest.length; i++) {
      const x = rest[i]
      if (/^-[fsw]$/.test(x)) {
        i++
        continue
      }
      if (x === '-' || !x.startsWith('-')) operands++
      else if (
        !/^-(?:[cdDiuz]+|[fsw]\d+)$|^--(?:count|repeated|all-repeated|ignore-case|unique|zero-terminated|(?:skip-fields|skip-chars|check-chars)=\d+)$/.test(
          x,
        )
      )
        return false
    }
    return operands <= 1
  }
  if (prog === 'git') {
    // `git -C <dir>` and `--no-pager` only; any other option before the subcommand (-c, --exec-path, ...) is not plain
    let k = 0
    for (;;) {
      if (rest[k] === '-C' && rest[k + 1] !== undefined && !rest[k + 1].includes(PH)) k += 2
      else if (rest[k] === '--no-pager') k++
      else break
    }
    const sub = rest[k]
    const opts = rest.slice(k + 1)
    if (sub === 'commit') {
      for (let i = 0; i < opts.length; i++) {
        const x = opts[i]
        if (GIT_COMMIT_VALUED.has(x)) {
          if (opts[++i] === undefined) return false
        } else if (!GIT_COMMIT_BARE.has(x)) return false
      }
      return true
    }
    const ok = GIT_OPTS.get(sub)
    if (!ok) return false
    for (const x of opts) {
      // after `--` come paths, except for pull, which hands those words to fetch as options (review 4 F-2)
      if (x === '--' && sub !== 'pull') return true
      if (x.startsWith('-') && !ok.test(x)) return false
    }
    return true
  }
  if (prog === 'gh') return ghSafe(rest)
  return false
}

/**
 * True when the whole line is plain data commands: every simple command is plain (see isPlainData),
 * joined only by ; && || | and newlines (pipes thus only between plain commands), with redirections to
 * files and here-documents only into those commands. A subshell, process substitution, background
 * `&`, unterminated quote or any other command anywhere keeps the line out.
 */
export function isPlainLine(command) {
  const segs = parseShell(command)
  if (segs.weird || segs.ambiguous || segs.length === 0 || !segs.every(isPlainData)) return false
  // git runs what its config, attributes and hooks name: a line that runs git and also writes a file
  // (anything but /dev/null or another descriptor) or names a git file is not plain (review 1 F-2)
  if (!segs.some((s) => stripRedirs(s.words, s.quoted).args[0] === 'git')) return true
  return !segs.some((s) => writesFile(s.words) || s.words.some((w) => GIT_FILE.test(w)))
}
