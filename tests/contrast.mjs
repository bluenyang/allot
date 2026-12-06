// spec 002 V-4, spec 007 V-7(a), spec 019 S-1: WCAG contrast of the palette in apps/web/src/styles/tokens.css, light and dark.
//   node tests/contrast.mjs   → exit 0 only when every pair meets its minimum
// Reads the tokens from the light `:root{…}` block and both dark blocks (which must be identical).
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../apps/web/src/styles/tokens.css', import.meta.url), 'utf8')

function tokens(block) {
  const out = {}
  for (const m of block.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\b/g))
    out[m[1]] = m[2].toLowerCase()
  return out
}
const light = tokens(css.match(/^:root\{([\s\S]*?)\n\}/m)?.[1] ?? '')
const darkMedia = tokens(
  css.match(
    /@media \(prefers-color-scheme: dark\)\{:root:not\(\[data-theme="light"\]\)\{([\s\S]*?)\}\}/,
  )?.[1] ?? '',
)
const darkAttr = tokens(css.match(/:root\[data-theme="dark"\]\{([\s\S]*?)\}/)?.[1] ?? '')

let failed = 0
const ok = (cond, msg) => {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${msg}`)
  if (!cond) failed++
}

ok(Object.keys(light).length > 20, `light tokens found (${Object.keys(light).length})`)
ok(Object.keys(darkMedia).length > 20, `dark tokens found (${Object.keys(darkMedia).length})`)
ok(JSON.stringify(darkMedia) === JSON.stringify(darkAttr), 'both dark blocks are identical')

const lum = (hex) => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a, b) => {
  const x = lum(a),
    y = lum(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

const PAIRS = [
  ['text', 'bg', 7],
  ['text', 'surface', 7],
  ['text-2', 'surface', 7],
  ['muted', 'surface', 4.5],
  ['muted', 'surface-2', 4.5],
  ['muted', 'fill', 4.5],
  ['muted', 'bg', 4.5],
  ['subtle', 'surface', 4.5],
  ['subtle', 'surface-2', 4.5],
  ['subtle', 'bg', 4.5],
  ['primary-text', 'surface', 4.5],
  ['primary-text', 'surface-2', 4.5],
  ['primary-text', 'primary-soft', 4.5],
  ['primary-ink', 'primary', 4.5],
  ['accent-text', 'surface', 4.5],
  ['accent-text', 'accent-soft', 4.5],
  ['neg-text', 'surface', 4.5],
  ['neg-text', 'neg-soft', 4.5],
  ['info-text', 'surface', 4.5],
  ['info-text', 'info-soft', 4.5],
  ['border-strong', 'surface', 1.3],
  ['spend-mute', 'surface', 1.3],
  ['warn-line', 'surface', 1.3],
  ['primary', 'surface', 3],
  ['accent', 'surface', 3],
  ['primary-hover', 'surface', 4.5],
  ['primary-hover', 'bg', 4.5],
  ['sat', 'surface', 4.5],
  ['sun', 'surface', 4.5],
  ['up', 'surface', 4.5],
  ['up', 'up-soft', 4.5],
  // selected grounds (--sel is grey in dark) keep the selected text readable
  ['primary-text', 'fill', 4.5],
  // dark orange badge pair (D-10): a count badge on the accent colour takes the dark ink, never the light text
  ['accent-ink', 'accent', 4.5],
  ['#16201b', '#ed7b26', 4.5],
  ['#16201b', '#ed7b26', 3],
  ...[1, 2, 3, 4, 5, 6].flatMap((i) => [
    [`c${i}`, 'surface', 3],
    ['av-ink', `c${i}`, 4.5],
  ]),
  // spec 019 S-1: meaning colours — the ink reads on the card and on its own pale, the mark stands out from the card
  ...['in', 'out', 'spend', 'rest', 'warn', 'living', 'saving', 'invest', 'bal'].flatMap((m) => [
    [`${m}-text`, 'surface', 4.5],
    [`${m}-text`, `${m}-soft`, 4.5],
    [m, 'surface', 3],
  ]),
  // V-8 c2: the phase chips (1 grey, 2 green, 3 slate)
  ['text-2', 'fill', 4.5],
  ['phase3-text', 'phase3-soft', 4.5],
  ['phase3-text', 'surface', 4.5],
  // V-8 c5: text on the card bill's ground
  ['text', 'node-bill-bg', 7],
  ['muted', 'node-bill-bg', 4.5],
  ['subtle', 'node-bill-bg', 4.5],
  ['tip-ink', 'tip-bg', 4.5],
  ['text', 'panel', 7],
  ['subtle', 'panel', 4.5],
]

for (const [mode, t] of [
  ['light', light],
  ['dark', darkMedia],
]) {
  for (const [a, b, min] of PAIRS) {
    const ca = a.startsWith('#') ? a : t[a]
    const cb = b.startsWith('#') ? b : t[b]
    if (!ca || !cb) {
      ok(false, `${mode} ${a}/${b}: token missing`)
      continue
    }
    const r = ratio(ca, cb)
    ok(r >= min, `${mode} ${a} ${ca} on ${b} ${cb}: ${r.toFixed(2)} (min ${min})`)
  }
}

console.log(failed === 0 ? '\nALL PASS' : `\n${failed} FAILED`)
process.exit(failed === 0 ? 0 : 1)
