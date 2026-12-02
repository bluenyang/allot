// spec 019 S-11 (W-9): the ribbon map's layout (`layoutSankey`) — cards never overlap, a ribbon's thickness is its
// amount on one scale, the ribbons out of a card stay inside its height, and a card of column 2 sits beside its source.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { layoutSankey, type SankeyLink, type SankeyNode } from '../../src/lib/sankey'

const nodes: SankeyNode[] = [
  { id: 'pay', col: 0 }, { id: 'a', col: 1 }, { id: 'b', col: 1 }, { id: 'c', col: 1 }, { id: 'd', col: 1 },
  { id: 'x', col: 2 }, { id: 'y', col: 2 }, { id: 'z', col: 2 },
]
const links: SankeyLink[] = [
  { from: 'pay', to: 'a', amount: 900_000 }, { from: 'pay', to: 'b', amount: 300_000 }, { from: 'pay', to: 'c', amount: 0 }, { from: 'pay', to: 'd', amount: 1_400_000 },
  { from: 'a', to: 'x', amount: 45_000 }, { from: 'b', to: 'y', amount: 150_000 }, { from: 'b', to: 'z', amount: 100_000 },
]
const L = layoutSankey(nodes, links, { width: 690 })
const rect = (id: string) => L.rects.find((r) => r.id === id)!
const path = (to: string) => L.paths.find((p) => p.to === to)!

test('columns: left to right, no card overlaps another in its column', () => {
  assert.ok(rect('pay').x + rect('pay').w < rect('a').x)
  assert.ok(rect('a').x + rect('a').w < rect('x').x)
  assert.equal(rect('x').x + rect('x').w, 690)
  for (const c of [1, 2] as const) {
    const col = L.rects.filter((r) => r.col === c).sort((p, q) => p.y - q.y)
    for (let i = 1; i < col.length; i++) assert.ok(col[i]!.y >= col[i - 1]!.y + col[i - 1]!.h, `${col[i]!.id}`)
  }
  assert.equal(L.height, Math.max(...L.rects.map((r) => r.y + r.h)))
})

test('column 2 sits beside its source; a taken place moves it lower', () => {
  assert.equal(rect('x').y, rect('a').y)
  assert.equal(rect('y').y, rect('b').y)
  assert.equal(rect('z').y, rect('y').y + rect('y').h + 16)
})

test('thickness is the amount on one scale; an empty ribbon is a hairline; the ribbons out of the pay card fit inside it', () => {
  assert.ok(Math.abs(path('a').width / path('d').width - 900 / 1400) < 0.01)
  assert.equal(path('c').width, 0)
  assert.ok(path('c').d.startsWith('M'))
  assert.ok(path('x').width >= 2) // small money still shows
  const out = L.paths.filter((p) => p.from === 'pay').reduce((a, p) => a + p.width, 0)
  assert.ok(out <= rect('pay').h - 20 + 0.5, String(out))
  assert.ok(Math.max(...L.paths.map((p) => p.width)) <= 44)
})

test('a narrow width keeps the three columns apart; no links, no ribbons', () => {
  const n = layoutSankey(nodes, links, { width: 300 })
  assert.ok(n.width >= 150 + 206 + 174)
  const e = layoutSankey([{ id: 'pay', col: 0 }], [], { width: 690 })
  assert.deepEqual(e.paths, [])
  assert.equal(e.rects.length, 1)
})
