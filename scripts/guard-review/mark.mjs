import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { commonRoot, git, parseRecord, projectDir, recordFile, reviewerModels } from './record.mjs'
import { DEFAULT_REFS, riskFiles } from './risk.mjs'

function fail(msg) {
  console.error(`guard-review: ${msg}`)
  process.exit(1)
}

const MARK_FORM = 'pnpm review:mark --review <file> | --proof <file> [<branch>] [<commit>]'

export function mark(args) {
  const i = args.findIndex((a) => a === '--review' || a === '--proof')
  if (i < 0 || !args[i + 1] || args[i + 1].startsWith('--'))
    fail(`a review or proof record is required: ${MARK_FORM}`)
  const mode = args[i] === '--review' ? 'review' : 'proof'
  const file = args[i + 1]
  const rest = args.filter((_, k) => k !== i && k !== i + 1)
  if (rest.some((a) => a.startsWith('--')))
    fail(`one of --review or --proof, with its record after it: ${MARK_FORM}`)
  const dir = projectDir()
  const root = commonRoot(dir)
  const path = resolve(process.cwd(), file)
  if (!existsSync(path) || !statSync(path).isFile())
    fail(`record ${file} does not exist (${MARK_FORM})`)
  const text = readFileSync(path, 'utf8')
  let table = null
  let models = []
  let open = 0
  if (mode === 'review') {
    models = [...text.matchAll(/^model:[ \t]*(\S.*?)[ \t]*$/gm)].map((m) => m[1])
    if (models.length === 0)
      fail(`review record ${file} has no \`model: <name>\` line (${MARK_FORM})`)
    try {
      table = reviewerModels(readFileSync(join(root, '.loctx', 'delegation.local.md'), 'utf8'))
    } catch {
      /* no personal table */
    }
    const unlisted = table ? models.find((m) => !table.includes(m)) : undefined
    if (unlisted)
      fail(
        `review record model ${unlisted} is not a pl/code-reviewer or pl/doc-reviewer model of .loctx/delegation.local.md (${[...new Set(table)].join(', ')})`,
      )
    const counts = [...text.matchAll(/^important:[ \t]*(\d+)[ \t]*$/gm)].map((m) => Number(m[1]))
    if (counts.length !== 1)
      fail(
        `review record ${file} needs one line \`important: <n>\`, the Important findings still open (0 when none)`,
      )
    open = counts[0]
  } else if (!/^proof:[ \t]*\S/m.test(text)) {
    fail(
      `proof record ${file} has no \`proof: ...\` line (a passing reproduction test, the error gone, a grep result, a local edit within the flagged lines)`,
    )
  }
  const branch = rest[0] || git(dir, 'rev-parse', '--abbrev-ref', 'HEAD')
  let tip
  try {
    tip = git(dir, 'rev-parse', '--verify', `refs/heads/${branch}^{commit}`)
  } catch {
    fail(`no local branch ${branch}`)
  }
  let sha = tip
  if (rest[1]) {
    try {
      sha = git(dir, 'rev-parse', '--verify', `${rest[1]}^{commit}`)
    } catch {
      fail(`unknown commit ${rest[1]}`)
    }
    try {
      git(dir, 'merge-base', '--is-ancestor', sha, tip)
    } catch {
      fail(`${sha} is not the tip of ${branch} or one of its ancestors`)
    }
  }
  const out = recordFile(root, branch)
  mkdirSync(join(root, '.loctx', 'reviews'), { recursive: true })
  if (mode === 'review') {
    writeFileSync(out, `${open === 0 ? sha : 'none'}\nreviewed: ${sha}\nreview: ${file}\n`)
    console.log(
      `guard-review: ${open === 0 ? `cleared ${sha}` : `reviewed ${sha} with ${open} Important open, not cleared`} for ${branch} (${out}), review ${file} by ${models.join(', ')}`,
    )
    return
  }
  let prev = null
  try {
    prev = parseRecord(readFileSync(out, 'utf8'))
  } catch {
    /* no record yet */
  }
  if (!prev?.reviewed)
    fail(
      `no review recorded for ${branch}: run the first review and \`pnpm review:mark --review <file>\` first`,
    )
  try {
    git(dir, 'merge-base', '--is-ancestor', prev.reviewed, sha)
  } catch {
    fail(`${sha} does not descend from the reviewed commit ${prev.reviewed}; review it`)
  }
  // a record left by an earlier branch of the same name: its reviewed commit is already on the default branch (review 1 F-2)
  for (const ref of DEFAULT_REFS) {
    let onDefault = false
    try {
      git(dir, 'rev-parse', '--verify', '--quiet', `${ref}^{commit}`)
      git(dir, 'merge-base', '--is-ancestor', prev.reviewed, ref)
      onDefault = true
    } catch {
      /* no such ref, or not merged */
    }
    if (onDefault)
      fail(
        `the reviewed commit ${prev.reviewed.slice(0, 12)} is already on ${ref}: the record is from an earlier branch named ${branch}; run the first review and \`pnpm review:mark --review <file>\``,
      )
  }
  // both sides of a rename (--no-renames), paths unquoted (-z): review 1 F-3, F-6
  const changed = git(dir, 'diff', '--name-only', '--no-renames', '-z', prev.reviewed, sha)
    .split('\0')
    .filter(Boolean)
  const risky = riskFiles(changed)
  if (risky.length)
    fail(
      `the commits since the review (${prev.reviewed.slice(0, 12)}..${sha.slice(0, 12)}) touch a risk area (${risky.join(', ')}): review the changed part again and \`pnpm review:mark --review <file>\``,
    )
  writeFileSync(
    out,
    `${sha}\nreviewed: ${prev.reviewed}\n${prev.review ? `review: ${prev.review}\n` : ''}proof: ${file}\n`,
  )
  console.log(
    `guard-review: cleared ${sha} for ${branch} by proof ${file} (reviewed ${prev.reviewed}; ${changed.length} files since)`,
  )
}
