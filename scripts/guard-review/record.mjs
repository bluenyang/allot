import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

export const recordFile = (dir, branch) =>
  join(dir, '.loctx', 'reviews', `${encodeURIComponent(branch)}.sha`)

export function git(dir, ...args) {
  return execFileSync('git', args, {
    cwd: dir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
}

/** The folder that holds the common .loctx: the parent of the git common dir (the main checkout, also from a linked worktree). */
export function commonRoot(dir) {
  return dirname(git(dir, 'rev-parse', '--path-format=absolute', '--git-common-dir'))
}

export function projectDir() {
  return process.env.CLAUDE_PROJECT_DIR || git(process.cwd(), 'rev-parse', '--show-toplevel')
}

/** The record: { cleared, reviewed, review, proof }. A record of the earlier form (one SHA line) is cleared and reviewed at that SHA. */
export function parseRecord(text) {
  const lines = String(text ?? '').split('\n')
  const first = lines[0].trim()
  const cleared = first && first !== 'none' ? first : null
  const field = (k) =>
    lines
      .slice(1)
      .map((l) => l.match(new RegExp(`^${k}:[ \\t]*(\\S.*?)[ \\t]*$`)))
      .find(Boolean)?.[1] ?? null
  return {
    cleared,
    reviewed: field('reviewed') ?? cleared,
    review: field('review'),
    proof: field('proof'),
  }
}

export function readRecord(dir, branch) {
  try {
    return parseRecord(readFileSync(recordFile(commonRoot(dir), branch), 'utf8')).cleared
  } catch {
    return null
  }
}

/** Models the personal delegation table names for the review roles (pl/code-reviewer, pl/doc-reviewer), or null. */
export function reviewerModels(text) {
  const names = []
  for (const line of String(text).split('\n')) {
    const cells = line.split('|').map((c) => c.trim())
    if (cells.length < 3 || !/^pl\/(code|doc)-reviewer$/.test(cells[1])) continue
    for (const entry of cells[2]
      .split(',')
      .map((e) => e.trim())
      .filter(Boolean))
      names.push(entry, entry.split(/\s+/).pop())
  }
  return names.length ? names : null
}
