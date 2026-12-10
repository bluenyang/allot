import { type FlowNode } from '../../../components/ui/FlowRibbons.vue'
import { won } from '../../../components/ui/num'
import { mark as markColour } from '../../../components/ui/tone'
import { NODES, LINKS } from './shared'

export const KNODES: FlowNode[] = NODES.filter((n) => n.key !== 'payL' && n.key !== 'house').map(
  (n) => ({
    ...n,
    kind: n.key === 'sal' ? '통장 · 여유' : n.key === 'pay' ? '지출 · 구독' : '통장 · 저축',
    big: false,
    amountColor: n.key === 'pay' ? markColour('spend') : markColour('out'),
    ...(n.key === 'sal' ? { warn: '모자람', amount: `−${won(20000)}` } : {}),
    ...(n.key === 'emg' ? { deep: true, warn: '잔액 부족', amount: `−${won(50000)}` } : {}),
  }),
)

export const KLINKS = LINKS.filter((l) => l.to !== 'payL' && l.to !== 'house')

export const KCOLS = [
  { x: 0, w: 150, label: '통장' },
  { x: 250, w: 196, label: '통장' },
  { x: 520, w: 170, label: '지출' },
]

export const MHEAD = {
  key: 'pay',
  kind: '수입 · 25일',
  name: '월급',
  amount: won(3200000),
  value: 3200000,
  amountColor: markColour('in'),
}

export const MITEMS = [
  { key: 'liv', kind: '생활', name: '생활비 통장', amount: won(890000), value: 890000 },
  {
    key: 'hub',
    kind: '구독',
    name: '△△은행 통장 (이름이 길면 낱말 사이에서 줄을 바꿔요)',
    amount: won(330000),
    value: 330000,
  },
  { key: 'sav', kind: '저축', name: '적금', amount: won(400000), value: 400000 },
  {
    key: 'house',
    kind: '받을 통장이 없어요',
    name: '주택청약',
    amount: won(100000),
    value: 100000,
    dashed: true,
  },
]

export const MHEAD2 = {
  key: 'main',
  kind: '통장 · 여유',
  name: '급여 통장',
  amount: `−${won(20000)}`,
  value: 0,
  warn: '모자람',
}

export const MITEMS2 = [
  { key: 'inst', kind: '할부', name: '카드 대금', amount: won(150000), value: 150000 },
  { key: 'subs', kind: '구독', name: '바로 내는 구독', amount: won(43600), value: 43600 },
]

// worker B (지출): a 12-round strip, 6 paid, the 7th next
export const RSTRIP = Array.from({ length: 12 }, (_, i) => {
  const state: 'paid' | 'next' | 'left' = i < 6 ? 'paid' : i === 6 ? 'next' : 'left'
  return {
    state,
    tip: `${i + 1}회 · ${state === 'paid' ? '냄' : state === 'next' ? '다음 · 12월 28일' : '남음'} · ₩150,000`,
  }
})

export const RSTRIP_DONE = RSTRIP.map((c, i) => ({
  state: 'paid' as const,
  tip: `${i + 1}회 · 냄 · ₩150,000`,
}))
