import { type FlowNode } from '../../../components/ui/FlowRibbons.vue'
import { type TreeRow } from '../../../components/ui/FlowTree.vue'
import { won } from '../../../components/ui/num'
import { mark as markColour } from '../../../components/ui/tone'
import { NODES, dbars, DFULL } from './shared'

export const BAL = [
  ['11월', 315000],
  ['12월', 320000],
  ['1월', 325000],
  ['2월', 330000],
  ['3월', 335000],
  ['4월', 340000],
] as const

export const FULL = [
  '2026년 11월',
  '2026년 12월',
  '2027년 1월',
  '2027년 2월',
  '2027년 3월',
  '2027년 4월',
]

export const bars = BAL.map(([l, v], i) => ({
  label: l,
  value: v,
  current: i === 0,
  tip: `${FULL[i]} 예상 ${won(v)}`,
}))

// 잔액 예상 with a goal (worker C, 저축 · 투자): 지금 solid, the months ahead dashed, a value above each bar, the goal line
export const PROJ = [
  ['지금', 2800000],
  ['12월', 3200000],
  ['1월', 3600000],
  ['2월', 4000000],
  ['3월', 4400000],
  ['4월', 4800000],
] as const

export const pbars = PROJ.map(([l, v], i) => ({
  label: l,
  value: v,
  current: i === 0,
  projected: i > 0,
  top: `${v / 10000}만`,
  tip: `${l} · ${won(v)}`,
}))

export const PNODES: FlowNode[] = NODES.map((n) => ({
  ...n,
  sub: n.key === 'sal' ? '월급 통장' : n.key === 'hub' ? '구독 · 26일' : undefined,
  ...(n.key === 'house' ? { dashed: true, sub: '받을 통장이 없어요' } : {}),
}))

export const TREE: TreeRow[] = [
  {
    key: 'sal',
    depth: 0,
    name: '급여 통장',
    sub: '월급 통장',
    amount: won(3200000),
    icon: 'landmark',
    tone: 'in',
  },
  {
    key: 'hub',
    depth: 1,
    name: '△△은행 통장 (이름이 길면 낱말 사이에서 줄을 바꿔요)',
    sub: '구독 · 26일',
    amount: won(330000),
    icon: 'landmark',
  },
  {
    key: 'pay',
    depth: 2,
    name: '정기결제 7건',
    sub: '카드 대금 · 다음 달 14일',
    amount: won(154110),
    icon: 'card',
    tone: 'spend',
  },
  {
    key: 'house',
    depth: 1,
    name: '주택청약',
    sub: '받을 통장이 없어요',
    amount: won(100000),
    icon: 'alert',
    tone: 'warn',
    dashed: true,
  },
  {
    key: 'neg',
    depth: 1,
    name: '모자란 통장',
    sub: '여유',
    amount: `−${won(20000)}`,
    icon: 'wallet',
    tone: 'rest',
    bad: true,
  },
]

// worker A (spec 022 R-4): a dashed part (money not in yet), a month with nothing written, key/value lines, the design's
// flow cards with column titles and the short (모자람) look, the phone's two-stage flow
export const RATIO_DASH = [
  { label: '확인됨', value: 2100000, color: markColour('in') },
  {
    label: '예상',
    value: 1250000,
    color: markColour('in'),
    dashed: true,
    bg: 'bg-income-soft',
  },
]

export const dbarsNone = dbars.map((b, i) =>
  i >= 4 ? { ...b, none: true, tip: `${DFULL[i]} · 아직 안 적음` } : b,
)

export const KV = [
  { k: '들어오는 날', v: '매달 25일 · 휴일이면 앞날' },
  { k: '받는 통장', v: '급여 통장' },
  { k: '분배', v: '26일 · 5곳' },
  { k: '지난 4개월 평균 차이', v: `+${won(27520)}`, color: 'text-rest-ink', strong: true },
]
