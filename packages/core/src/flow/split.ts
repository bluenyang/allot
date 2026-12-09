import type { RemainderSplit } from '../data/types.ts'
import type { Flow, FlowLink, FlowNode } from './types.ts'

/**
 * What the map of 돈의 흐름 draws of a month's flow (spec 019 S-17, S-18): every node but the targets that are absent
 * (nothing this month) or kept (money that stays in the pay account), and the ribbons between the nodes drawn. `kept` are
 * the kept targets with money this month (drawn inside the pay card), `absent` the targets with nothing ('이번 달에 없음').
 */
export function drawnOf(f: Pick<Flow, 'nodes' | 'links'>): {
  nodes: FlowNode[]
  links: FlowLink[]
  kept: FlowNode[]
  absent: FlowNode[]
} {
  const nodes = f.nodes.filter((n) => !n.absent && !n.kept)
  const ids = new Set(nodes.map((n) => n.id))
  return {
    nodes,
    links: f.links.filter((l) => ids.has(l.from) && ids.has(l.to)),
    kept: f.nodes.filter((n) => n.kept && !n.absent),
    absent: f.nodes.filter((n) => n.absent && !n.gone),
  }
}

/** The remainder split by ratio: every item but the last is rounded to 10,000; the last takes what is left. */
export function splitRemainder(
  remainder: number,
  split: RemainderSplit[],
): (RemainderSplit & { amount: number })[] {
  const total = Math.max(remainder, 0)
  let left = total
  return split.map((x, i) => {
    const amount = i === split.length - 1 ? left : Math.round((total * x.ratio) / 10_000) * 10_000
    left -= amount
    return { ...x, amount }
  })
}
