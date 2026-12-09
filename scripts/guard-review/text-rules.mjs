// Allowlist: a command that looks like a PR operation is allowed only in one canonical form,
// standing alone; everything else is refused with the forms to use.
export const FORMS = [
  'gh pr create --head <branch> [--base <b>] [--title <t>] [--body-file <f>] [--draft]',
  'gh pr merge <number> [--merge] [--subject <s>] [--body <b>] [--body-file <f>] [--delete-branch]',
  '(each flag as its own token with its value as the next token; the command stands alone: no ; && || | & newline ` $ < >, no env assignment, plain `gh`)',
].join('\n  ')

export const SAFE_PR = new Set([
  'view',
  'checks',
  'list',
  'diff',
  'status',
  'edit',
  'close',
  'comment',
  'ready',
  'reopen',
])

// Text rules: the default for every command, and the only reading of hook input that is not JSON with a string command (so there
// are no command words to look at): any reading of the text that spells a PR operation.
// `gh pr` followed by anything but a literal safe subcommand (so `gh pr ${x}ge`, `gh pr $(echo merge)`)
const UNKNOWN_PR = new RegExp(
  `\\bgh\\s+pr\\s+(?!(?:${[...SAFE_PR].join('|')})(?=$|[\\s"'}\\],\\;&|)]))`,
)
export const looksLikePr = (t) =>
  (/\bgh\b/.test(t) && /\bpr\b/.test(t) && /\b(create|merge)\b/.test(t)) ||
  (/\bgh\b/.test(t) && /\bapi\b/.test(t) && /\b(pulls|merge)\b/.test(t)) ||
  UNKNOWN_PR.test(t)

export const decodeEscapes = (t) =>
  t
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(
      /\\([tnr/bf"\\])/g,
      (_, c) => ({ t: '\t', n: '\n', r: '\r', b: '\b', f: '\f' })[c] ?? c,
    )
