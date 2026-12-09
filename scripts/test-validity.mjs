#!/usr/bin/env node
// Names every test that is no longer valid, every test with no entry in tests/validity.yaml, and every entry whose test is
// gone. It only reads: it never deletes or edits a file (the gates are check-only). Exit 1 when it prints anything.
//   pnpm test:validity
// Conditions of an entry (all must hold): spec "<id>" (.agents/spec/<id>_*/spec.md `status:` is not done), file <path>
// (exists), rule "<file>: <phrase>" (the phrase is still in the file), until "<version>" (docs/ROADMAP.md does not say
// the version is released yet).
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (p) => readFileSync(join(ROOT, p), 'utf8')

/** The manifest is a list of entries: `- file:`, `  title:`, `  reason:`, `  valid_while:` and `    - <kind>: <value>` lines. */
function parseManifest(text) {
  const entries = []
  let cur = null
  // a YAML scalar: double-quoted (JSON escapes), single-quoted ('' is one quote; the formatter writes a title that holds
  // a double quote this way), or plain
  const scalar = (v) =>
    v.startsWith('"')
      ? JSON.parse(v)
      : v.startsWith("'") && v.endsWith("'")
        ? v.slice(1, -1).replaceAll("''", "'")
        : v
  for (const [i, raw] of text.split('\n').entries()) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue
    let m
    if ((m = raw.match(/^- file: (.+)$/))) {
      cur = { file: scalar(m[1]), title: null, reason: null, when: [], line: i + 1 }
      entries.push(cur)
    } else if (!cur) throw new Error(`tests/validity.yaml:${i + 1}: text before the first entry`)
    else if ((m = raw.match(/^  (title|reason): (.+)$/))) cur[m[1]] = scalar(m[2])
    else if (/^  valid_while:\s*$/.test(raw)) continue
    else if ((m = raw.match(/^    - (spec|file|rule|until): (.+)$/)))
      cur.when.push({ kind: m[1], value: scalar(m[2]) })
    else throw new Error(`tests/validity.yaml:${i + 1}: cannot read "${raw}"`)
  }
  return entries
}

/** The titles of the test( ... ) calls of a file: the string right after `test(`, escapes taken out. */
function titlesOf(path) {
  const src = read(path)
  const out = []
  for (const m of src.matchAll(/(?<![\w.])test\(\s*(['"`])/g)) {
    const q = m[1]
    let i = m.index + m[0].length
    let buf = ''
    while (i < src.length && src[i] !== q) {
      if (src[i] === '\\' && q !== '`') {
        buf += src[i + 1]
        i += 2
        continue
      }
      buf += src[i++]
    }
    out.push(buf)
  }
  return out
}

function testFiles() {
  const list = (dir, suffix) =>
    existsSync(join(ROOT, dir))
      ? readdirSync(join(ROOT, dir))
          .filter((f) => f.endsWith(suffix))
          .sort()
          .map((f) => `${dir}/${f}`)
      : []
  return [
    ...list('tests/unit', '.test.ts'),
    ...list('packages/core/tests', '.test.ts'),
    ...list('tests/e2e', '.spec.ts'),
  ]
}

/** null when the condition holds, else why it does not. */
function check({ kind, value }) {
  if (kind === 'file') return existsSync(join(ROOT, value)) ? null : `file ${value} is gone`
  if (kind === 'rule') {
    const at = value.indexOf(': ')
    if (at < 0) return `rule "${value}" is not "<file>: <phrase>"`
    const file = value.slice(0, at)
    const phrase = value.slice(at + 2)
    if (!existsSync(join(ROOT, file))) return `rule: ${file} is gone`
    return read(file).includes(phrase) ? null : `${file} no longer says "${phrase}"`
  }
  if (kind === 'spec') {
    const dir = existsSync(join(ROOT, '.agents/spec'))
      ? readdirSync(join(ROOT, '.agents/spec')).find((d) => d.startsWith(`${value}_`))
      : undefined
    const file = dir ? `.agents/spec/${dir}/spec.md` : null
    if (!file || !existsSync(join(ROOT, file))) return `spec ${value} has no spec.md`
    const head = read(file).split('\n---')[0]
    const status = head.match(/^status:\s*(\S+)/m)?.[1]
    if (!status) return `spec ${value} has no status`
    return status === 'done' ? `spec ${value} is done` : null
  }
  if (kind === 'until') {
    const road = read('docs/ROADMAP.md')
    const esc = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return new RegExp(`(^|[^\\w.-])${esc} released`).test(road) ? `${value} is released` : null
  }
  return `unknown condition ${kind}`
}

const problems = []
const entries = parseManifest(read('tests/validity.yaml'))
const key = (f, t) => `${f}\u0000${t}`
const have = new Map()
for (const e of entries) {
  if (!e.title || !e.reason || e.when.length === 0)
    problems.push(
      `tests/validity.yaml:${e.line}: entry of ${e.file} lacks a title, a reason or a condition`,
    )
  const k = key(e.file, e.title)
  if (have.has(k))
    problems.push(`tests/validity.yaml:${e.line}: duplicate entry for "${e.title}" (${e.file})`)
  have.set(k, e)
}
const seen = new Set()
for (const f of testFiles()) {
  for (const t of titlesOf(f)) {
    const k = key(f, t)
    seen.add(k)
    const e = have.get(k)
    if (!e) {
      problems.push(`NO ENTRY  ${f}: ${t}`)
      continue
    }
    const why = e.when.map(check).filter(Boolean)
    if (why.length) problems.push(`INVALID   ${f}: ${t}\n          ${why.join('; ')}`)
  }
}
for (const e of entries)
  if (e.title && !seen.has(key(e.file, e.title)))
    problems.push(`NO TEST   tests/validity.yaml:${e.line}: ${e.file}: ${e.title}`)

if (problems.length) {
  console.log(problems.join('\n'))
  console.log(
    `\n${problems.length} problem(s). Delete each invalid test and its entry in a "test: drop ... (validity)" commit, then run the tests.`,
  )
  process.exit(1)
}
console.log(`test:validity: ${entries.length} tests, every condition holds`)
