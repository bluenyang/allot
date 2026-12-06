// The ribbon map of 돈의 흐름 (spec 019 S-11, kit `ribbons()` / `.dmap`): where the cards of the three columns sit and
// the ribbons between them. Pure: it reads only the nodes, the links and the map's width, so the unit tests can call it.
// A ribbon's thickness is its amount (one scale for the whole map, at least 2px when it carries money); the ribbons
// out of a card are stacked over its middle in the order of the cards they reach, and so are the ribbons into a card.
// Column 1 is stacked from the top; a card of column 2 sits beside the card it comes from (lower when that place is
// taken); the pay card sits beside the middle of column 1.

export interface SankeyNode {
  id: string
  col: 0 | 1 | 2
}
export interface SankeyLink {
  from: string
  to: string
  amount: number
}
export interface SankeyOpts {
  width: number
  /** card heights: the pay card, the others */
  payH?: number
  nodeH?: number
  gap?: number
  /** widths of the three columns */
  colW?: readonly [number, number, number]
  /** the thickest ribbon */
  maxRibbon?: number
}
export interface SankeyRect {
  id: string
  col: 0 | 1 | 2
  x: number
  y: number
  w: number
  h: number
}
export interface SankeyPath {
  from: string
  to: string
  amount: number
  width: number
  d: string
}
export interface SankeyLayout {
  rects: SankeyRect[]
  paths: SankeyPath[]
  height: number
  width: number
}

const r1 = (n: number) => Math.round(n * 10) / 10

export function layoutSankey(
  nodes: readonly SankeyNode[],
  links: readonly SankeyLink[],
  o: SankeyOpts,
): SankeyLayout {
  const payH = o.payH ?? 112
  const nodeH = o.nodeH ?? 76
  const gap = o.gap ?? 16
  const [w0, w1, w2] = o.colW ?? [150, 206, 174]
  const maxRibbon = o.maxRibbon ?? 44
  const width = Math.max(o.width, w0 + w1 + w2 + 48)
  const free = width - w0 - w1 - w2
  const xs = [0, w0 + Math.round(free * 0.64), width - w2]
  const ws = [w0, w1, w2]

  const rects = new Map<string, SankeyRect>()
  const col = (c: 0 | 1 | 2) => nodes.filter((n) => n.col === c)
  let y = 0
  for (const n of col(1)) {
    rects.set(n.id, { id: n.id, col: 1, x: xs[1]!, y, w: ws[1]!, h: nodeH })
    y += nodeH + gap
  }
  const col1Bottom = Math.max(0, y - gap)
  const sourceOf = (id: string) => links.find((l) => l.to === id)?.from
  let bottom2 = -gap
  for (const n of col(2)) {
    const src = rects.get(sourceOf(n.id) ?? '')
    const want = src && src.col === 1 ? src.y : 0
    const at = Math.max(want, bottom2 + gap)
    rects.set(n.id, { id: n.id, col: 2, x: xs[2]!, y: at, w: ws[2]!, h: nodeH })
    bottom2 = at + nodeH
  }
  const pays = col(0)
  const span = Math.max(col1Bottom, payH)
  pays.forEach((n, i) =>
    rects.set(n.id, {
      id: n.id,
      col: 0,
      x: xs[0]!,
      y: Math.max(0, Math.round(span / 2 - payH / 2)) + i * (payH + gap),
      w: ws[0]!,
      h: payH,
    }),
  )

  // one scale: the ribbons out of a card fit in its height less a margin, and none is thicker than maxRibbon
  const outOf = (id: string) => links.filter((l) => l.from === id)
  const maxAmount = Math.max(0, ...links.map((l) => l.amount))
  let scale = maxAmount > 0 ? maxRibbon / maxAmount : 0
  for (const n of nodes) {
    const sum = outOf(n.id).reduce((a, l) => a + l.amount, 0)
    const room = rects.get(n.id)!.h - 20
    if (sum > 0) scale = Math.min(scale, room / sum)
  }
  const thick = (a: number) => (a > 0 ? Math.max(2, a * scale) : 0)

  const paths: SankeyPath[] = []
  const sOff = new Map<string, number>()
  const tOff = new Map<string, number>()
  const midY = (r: SankeyRect) => r.y + r.h / 2
  for (const n of nodes) {
    const r = rects.get(n.id)!
    const outs = outOf(n.id)
      .slice()
      .sort((a, b) => rects.get(a.to)!.y - rects.get(b.to)!.y)
    const outSum = outs.reduce((a, l) => a + thick(l.amount), 0)
    sOff.set(n.id, midY(r) - outSum / 2)
    const ins = links.filter((l) => l.to === n.id)
    const inSum = ins.reduce((a, l) => a + thick(l.amount), 0)
    tOff.set(n.id, midY(r) - inSum / 2)
  }
  const ordered = links
    .slice()
    .sort(
      (a, b) =>
        rects.get(a.from)!.y - rects.get(b.from)!.y || rects.get(a.to)!.y - rects.get(b.to)!.y,
    )
  for (const l of ordered) {
    const s = rects.get(l.from)
    const t = rects.get(l.to)
    if (!s || !t) continue
    const w = thick(l.amount)
    const sy = sOff.get(l.from)!
    const ty = tOff.get(l.to)!
    sOff.set(l.from, sy + w)
    tOff.set(l.to, ty + w)
    const sx = s.x + s.w
    const tx = t.x
    const mx = (sx + tx) / 2
    // an empty ribbon is a hairline through the middle of where it would be
    const [a0, a1, b0, b1] =
      w > 0 ? [sy, sy + w, ty, ty + w] : [sy - 0.5, sy + 0.5, ty - 0.5, ty + 0.5]
    const d = `M${r1(sx)} ${r1(a0)}C${r1(mx)} ${r1(a0)} ${r1(mx)} ${r1(b0)} ${r1(tx)} ${r1(b0)}L${r1(tx)} ${r1(b1)}C${r1(mx)} ${r1(b1)} ${r1(mx)} ${r1(a1)} ${r1(sx)} ${r1(a1)}Z`
    paths.push({ from: l.from, to: l.to, amount: l.amount, width: r1(w), d })
  }
  const height = Math.max(0, ...[...rects.values()].map((r) => r.y + r.h))
  return { rects: [...rects.values()], paths, height, width }
}

/**
 * The map of income, allotment and outgo cards (spec 019 S-32): any number of columns, left to right, of one card width
 * (the width shared out, never narrower than `minW`: a map with more columns than fit gets wider and the screen scrolls
 * it). Columns 0 and 1 (the incomes, the allotment cards) are stacked from the top; a card of a later column sits beside the card it hangs off (`source`, else the
 * first ribbon into it), lower when that place is taken, in the order given (by date, S-27). Ribbons as `layoutSankey`: one scale, stacked over the middle of each card.
 */
export interface MapNode {
  id: string
  col: number
  source?: string
  /** this card's height (else nodeH) */ h?: number
}
export interface MapOpts {
  width: number
  nodeH?: number
  payH?: number
  gap?: number
  minW?: number
  maxW?: number
  gapX?: number
  maxRibbon?: number
}
export interface MapRect {
  id: string
  col: number
  x: number
  y: number
  w: number
  h: number
}
export interface MapLayout {
  rects: MapRect[]
  paths: SankeyPath[]
  height: number
  width: number
  cols: number
  nodeW: number
}

export function layoutMap(
  nodes: readonly MapNode[],
  links: readonly SankeyLink[],
  o: MapOpts,
): MapLayout {
  const nodeH = o.nodeH ?? 84
  const payH = o.payH ?? 112
  const gap = o.gap ?? 12
  const gapX = o.gapX ?? 32
  const maxRibbon = o.maxRibbon ?? 40
  const cols = Math.max(1, ...nodes.map((n) => n.col + 1))
  const share = Math.floor((o.width - gapX * (cols - 1)) / cols)
  // never narrower than an eight-figure amount at the smallest size beside the icon (rc2-8b: amounts are never cut)
  const nodeW = Math.max(o.minW ?? 146, Math.min(o.maxW ?? 200, share))
  const width = Math.max(o.width, cols * nodeW + (cols - 1) * gapX)
  // spread the columns over the width when the cards are at their widest
  const step = cols > 1 ? (width - nodeW) / (cols - 1) : 0
  const xOf = (c: number) => Math.round(c * step)
  const hs = new Map(nodes.filter((n) => n.h).map((n) => [n.id, n.h!]))
  const hOf = (id: string) => hs.get(id) ?? (id === 'pay' ? payH : nodeH)
  const rects = new Map<string, MapRect>()
  const sourceOf = (n: MapNode) => n.source ?? links.find((l) => l.to === n.id)?.from
  // column 0, from the top
  let y0 = 0
  for (const n of nodes.filter((x) => x.col === 0)) {
    rects.set(n.id, { id: n.id, col: 0, x: xOf(0), y: y0, w: nodeW, h: hOf(n.id) })
    y0 += hOf(n.id) + gap
  }
  for (let c = 1; c < cols; c++) {
    const col = nodes.filter((x) => x.col === c)
    // beside the card each hangs off, in that card's order down the column, then in the order given
    const order = col
      .map((n, i) => ({ n, i, at: rects.get(sourceOf(n) ?? '')?.y ?? 0 }))
      .sort((a, b) => a.at - b.at || a.i - b.i)
    let bottom = -gap
    for (const { n, at } of order) {
      // the second column (the allotment cards, fed by every income) is stacked from the top, as the first
      const want = c === 1 ? 0 : at
      const y = Math.max(want, bottom + gap)
      rects.set(n.id, { id: n.id, col: c, x: xOf(c), y, w: nodeW, h: hOf(n.id) })
      bottom = y + hOf(n.id)
    }
  }
  const outOf = (id: string) => links.filter((l) => l.from === id && rects.has(l.to))
  const inOf = (id: string) => links.filter((l) => l.to === id && rects.has(l.from))
  const maxAmount = Math.max(0, ...links.map((l) => l.amount))
  let scale = maxAmount > 0 ? maxRibbon / maxAmount : 0
  for (const n of nodes) {
    const room = rects.get(n.id)!.h - 20
    for (const sum of [
      outOf(n.id).reduce((a, l) => a + l.amount, 0),
      inOf(n.id).reduce((a, l) => a + l.amount, 0),
    ])
      if (sum > 0) scale = Math.min(scale, room / sum)
  }
  const thick = (a: number) => (a > 0 ? Math.max(2, a * scale) : 0)
  const sOff = new Map<string, number>()
  const tOff = new Map<string, number>()
  const midY = (r: MapRect) => r.y + r.h / 2
  for (const n of nodes) {
    const r = rects.get(n.id)!
    sOff.set(n.id, midY(r) - outOf(n.id).reduce((a, l) => a + thick(l.amount), 0) / 2)
    tOff.set(n.id, midY(r) - inOf(n.id).reduce((a, l) => a + thick(l.amount), 0) / 2)
  }
  const paths: SankeyPath[] = []
  const ordered = links
    .filter((l) => rects.has(l.from) && rects.has(l.to))
    .sort(
      (a, b) =>
        rects.get(a.from)!.y - rects.get(b.from)!.y || rects.get(a.to)!.y - rects.get(b.to)!.y,
    )
  for (const l of ordered) {
    const s = rects.get(l.from)!
    const t = rects.get(l.to)!
    const w = thick(l.amount)
    const sy = sOff.get(l.from)!
    const ty = tOff.get(l.to)!
    sOff.set(l.from, sy + w)
    tOff.set(l.to, ty + w)
    const sx = s.x + s.w
    const tx = t.x
    const mx = (sx + tx) / 2
    const [a0, a1, b0, b1] =
      w > 0 ? [sy, sy + w, ty, ty + w] : [sy - 0.5, sy + 0.5, ty - 0.5, ty + 0.5]
    const d = `M${r1(sx)} ${r1(a0)}C${r1(mx)} ${r1(a0)} ${r1(mx)} ${r1(b0)} ${r1(tx)} ${r1(b0)}L${r1(tx)} ${r1(b1)}C${r1(mx)} ${r1(b1)} ${r1(mx)} ${r1(a1)} ${r1(sx)} ${r1(a1)}Z`
    paths.push({ from: l.from, to: l.to, amount: l.amount, width: r1(w), d })
  }
  const height = Math.max(0, ...[...rects.values()].map((r) => r.y + r.h))
  return { rects: [...rects.values()], paths, height, width, cols, nodeW }
}
