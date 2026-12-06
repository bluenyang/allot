// File line limits (spec 024 R-3; the user, 2026-12-06): .ts/.mjs 300, .vue 250 (the whole file, template included),
// tests 500 — blank lines and comments not counted. oxlint's max-lines enforces the same limits but reads only the
// <script> of a .vue file, so this check counts every .vue file whole. Part of `pnpm lint` (check-only, writes nothing).
// Exits 1 and lists each file over its limit.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const files = execFileSync(
  'git',
  ['ls-files', '-co', '--exclude-standard', 'apps', 'packages', 'tests', 'scripts'],
  {
    encoding: 'utf8',
  },
)
  .split('\n')
  .filter((f) => /\.(ts|vue|mjs)$/.test(f) && !f.endsWith('.d.ts') && !f.includes('/drizzle/'))

/** Lines that are neither blank nor only a comment (// …, /* … *\/, <!-- … -->). */
function counted(src) {
  let n = 0
  let block = false
  for (const raw of src.split('\n')) {
    const l = raw.trim()
    if (block) {
      if (l.includes('*/')) block = false
      continue
    }
    if (!l || l.startsWith('//')) continue
    if (l.startsWith('<!--') && l.endsWith('-->')) continue
    if (l.startsWith('/*')) {
      if (!l.includes('*/')) block = true
      continue
    }
    n++
  }
  return n
}

const over = []
for (const f of files) {
  const test = f.startsWith('tests/') || /\/tests\//.test(f) || /\.(test|spec)\.ts$/.test(f)
  const limit = test ? 500 : f.endsWith('.vue') ? 250 : 300
  const n = counted(readFileSync(f, 'utf8'))
  if (n > limit) over.push(`${f}: ${n} lines (limit ${limit})`)
}
if (over.length) {
  console.error(
    `check-lines: ${over.length} file(s) over the line limit (blank and comment lines not counted):`,
  )
  for (const o of over) console.error(`  ${o}`)
  process.exit(1)
}
console.log(`check-lines: ${files.length} files within the limits`)
