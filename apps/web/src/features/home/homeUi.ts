import { parseDate } from '@allot/core/calc'
import type { AllocationKind } from '@allot/core/data/types'

import { ICONS, type IconName } from '../../components/ui/icons'
import type { Tone } from '../../components/ui/tone'
import { fmtMoney } from '../../lib/display'

/** Where each target is managed (S-13: every 나갈 돈 line goes to its menu; /pay became /flow, spec 019 S-12). */
export const OUT_PATH: Record<AllocationKind, string> = {
  living: '/living',
  subscriptions: '/spend/subs',
  fixed: '/flow',
  saving: '/saving',
  invest: '/invest',
  remainder: '/flow',
}
/** 돈의 흐름 on the month 현황 shows (the flow page reads `?ym=`). */
export const flowTo = (ym: string) => `/flow?ym=${ym}`
/** A target's menu; 돈의 흐름 carries the month. */
export const outPath = (kind: AllocationKind, ym: string) =>
  OUT_PATH[kind] === '/flow' ? flowTo(ym) : OUT_PATH[kind]

export const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '±') + fmtMoney(Math.abs(n))
export const mdShort = (s: string) => {
  const d = parseDate(s)
  return `${d.getMonth() + 1}/${d.getDate()}`
}
/** The kit's icon for an app icon name (the old set wrote some with `k-`); an unknown one is the wallet. */
export const kitIcon = (name: string, fallback: IconName = 'wallet'): IconName => {
  const n = name.startsWith('k-') ? name.slice(2) : name
  return n in ICONS ? (n as IconName) : fallback
}

export interface SendRow {
  key: string
  name: string
  kind: AllocationKind
  amount: number
  tone: Tone
  icon: IconName
  sub: string
  to: string
}
