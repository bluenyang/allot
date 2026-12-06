// Plain data commands: they print, search or read files and run nothing. Options are limited to a
// small list per program; any other option makes the command "not plain" (so its line is scanned).
export const PLAIN_OPTIONS = {
  echo: /^-[neE]+$/,
  printf: /^--$/,
  cat: /^-[nAbEsTv]+$/,
  head: /^-(?:[qv]|n|c|\d+)$/,
  tail: /^-(?:[qvf]|n|c|\d+)$/,
  wc: /^-[lwcmL]+$/,
  // sort: no -o/--output (writes a file) and no --compress-program (runs one) — review 1 F-2
  sort: /^-[bdfghiMnrRsuVz]*(?:[kt].*)?$/,
  grep: /^(?:-[a-zA-Z]+|--(?:ignore-case|invert-match|line-number|count|files-with-matches|files-without-match|word-regexp|line-regexp|regexp|extended-regexp|fixed-strings|no-messages|quiet|recursive|include|exclude|no-filename|with-filename|only-matching|max-count|context|after-context|before-context|null)(?:=.*)?)$/,
}
PLAIN_OPTIONS.egrep = PLAIN_OPTIONS.grep
PLAIN_OPTIONS.fgrep = PLAIN_OPTIONS.grep
// More plain programs (retro 0.1.8, user: "보호는 두고 오탐만 줄임" — about ten harmless lines were refused in 0.1.8):
// they read, list or compare files and run no program named in their arguments, whatever their options
// (sort can, so it has an option list above). A line that also runs git is checked for writes (isPlainLine).
export const DATA_PROGS = new Set([
  'ls',
  'cd',
  'pwd',
  'mkdir',
  'cut',
  'tr',
  'diff',
  'cmp',
  'date',
  'basename',
  'dirname',
  'realpath',
  'readlink',
  'stat',
  'du',
  'df',
  'file',
  'nl',
  'tac',
  'rev',
  'column',
  'jq',
  'true',
  'false',
])
// git: each subcommand with the options an agent writes by habit (user, after three reviews of the denylist found a
// way through each time: "git은 허용 옵션 목록으로"). Any other option — one that runs a program (--exec,
// --upload-pack, --ext-diff, -x, ...), writes a file (--output), or an abbreviation git would accept — makes the
// command not plain. Words that are not options (paths, refs, values) and everything after `--` are data.
const LOG_OPTS = String.raw`-\d+|-n\d*|-[psiS]|-[SG].+|--oneline|--stat|--shortstat|--numstat|--name-only|--name-status|--summary|--graph|--decorate(?:=\w+)?|--no-decorate|--all|--reverse|--no-merges|--merges|--first-parent|--follow|--abbrev-commit|--left-right|--cherry-pick|--no-patch|--patch|--source|--boundary|--no-color|--color(?:=\w+)?|--date=[\w-]+|--(?:format|pretty|since|until|after|before|author|committer|grep|max-count|skip|diff-filter|abbrev)=.*`
export const GIT_OPTS = new Map(
  Object.entries({
    status: String.raw`-[sbz]+|-u(?:no|normal|all)?|--short|--branch|--porcelain(?:=v[12])?|--untracked-files(?:=(?:no|normal|all))?|--ignored|--ahead-behind|--no-ahead-behind`,
    log: LOG_OPTS,
    show: `${LOG_OPTS}|-q|--quiet`,
    diff: String.raw`-U\d+|-[wbRM]|--stat(?:=[\d,]+)?|--shortstat|--numstat|--name-only|--name-status|--summary|--cached|--staged|--check|--unified=\d+|--word-diff(?:=\w+)?|--color(?:=\w+)?|--no-color|--quiet|--exit-code|--ignore-all-space|--ignore-space-change|--diff-filter=\w+|--no-index|--merge-base|--find-renames`,
    add: '-[AuNfvn]+|--all|--update|--intent-to-add|--force|--verbose|--dry-run',
    restore: '-[SWqs]+|--staged|--worktree|--quiet|--source=.+',
    rm: '-[rfq]+|--cached|--quiet|--force',
    mv: '-[fkvn]+',
    fetch: String.raw`-[qpv]+|--quiet|--prune|--tags|--no-tags|--all|--depth=\d+|--unshallow|--verbose|--dry-run`,
    pull: '-[qv]+|--quiet|--ff-only|--ff|--no-ff|--rebase|--no-rebase|--prune|--tags|--no-edit',
    push: '-[qunvd]+|--quiet|--set-upstream|--tags|--follow-tags|--force-with-lease(?:=.+)?|--delete|--dry-run|--no-verify|--verbose',
    branch:
      '-[arvdDmMfu]+|--list|--show-current|--all|--remotes|--merged|--no-merged|--contains|--delete|--move|--force|--verbose|--no-color|--(?:set-upstream-to|sort|format)=.+',
    checkout: '-[bBqft]+|--detach|--track|--quiet|--force',
    switch: '-[cCqd]+|--detach|--create|--force-create|--quiet|--discard-changes',
    merge: '-[qm]|--quiet|--ff-only|--ff|--no-ff|--no-edit|--squash|--abort|--continue',
    'rev-parse': String.raw`-q|--quiet|--short(?:=\d+)?|--abbrev-ref|--verify|--show-toplevel|--git-dir|--git-common-dir|--absolute-git-dir|--is-inside-work-tree|--show-prefix|--symbolic-full-name`,
    'rev-list': String.raw`-n|-\d+|--count|--all|--left-right|--max-count=\d+|--reverse|--first-parent|--no-merges|--merges|--oneline`,
    'merge-base': '--is-ancestor|--all|--fork-point|--octopus',
    'ls-remote': '-[htbq]+|--heads|--tags|--branches|--refs|--quiet|--exit-code|--symref',
    'ls-files':
      '-[cdmosiuz]+|--others|--modified|--deleted|--cached|--stage|--exclude-standard|--error-unmatch|--ignored|--full-name',
    worktree: '-[bBfqv]+|--force|--detach|--porcelain|--quiet|--verbose|--expire=.+',
    tag: String.raw`-[lda]|-n\d*|-m|--list|--delete|--contains|--points-at|--(?:sort|format)=.+`,
    remote: '-v|--verbose',
    describe: String.raw`--tags|--always|--dirty|--exact-match|--long|--all|--abbrev=\d+`,
    shortlog: '-[sne]+|--summary|--numbered|--email|--all|--no-merges|--since=.+',
    blame: String.raw`-L.*|-[wselnf]+|--porcelain|--line-porcelain|--date=[\w-]+`,
    reflog: String.raw`-n\d*|-\d+|--oneline|--all|--date=[\w-]+|--format=.+`,
    'cat-file': '-[tspe]',
    'check-ignore': '-[vqn]+|--verbose|--quiet|--non-matching|--no-index',
    stash: '-[uqmp]|--include-untracked|--quiet|--stat|--patch',
  }).map(([k, v]) => [k, new RegExp(`^(?:${v})$`)]),
)
export const GIT_COMMIT_BARE = new Set(['-q', '-a', '-s', '--amend', '--no-edit', '--allow-empty'])
// -am and -qm end in -m: the next word is the message (review 5 N-1)
export const GIT_COMMIT_VALUED = new Set(['-m', '-am', '-qm', '-F', '--message', '--file'])
export const GH_BANNED = new Set(['--web', '-w', '-F', '--body-file', '--editor', '-e'])
