import type { RouteLocationRaw } from 'vue-router'

import type { MiniBar } from '../../components/ui/MiniBars.vue'
import type { TileBars, TileMeter } from '../../components/ui/StatTile.vue'
import type { Tone } from '../../components/ui/tone'
import type { Trend } from '../../lib/trend'

export interface ViewTile {
  k: string
  tone: Tone
  label: string
  value: string
  sub?: string | { text: string; tip: string }
  warn?: string
  link?: { label: string; to: RouteLocationRaw }
  trend?: Trend
  meter?: TileMeter
  bars?: TileBars
}
export interface ViewCell {
  label: string
  value: string
  sub?: string
  big?: boolean
  action?: { label: string; aria: string }
}
export interface ViewRow {
  id: string
  name: string
  sub?: string
  tags?: string[]
  amount: string
  amountSub?: string
  acct?: string
  goal?: { text: string; w: number | null; label: string; warn?: boolean }
  end?: string
}
export interface ViewDetail {
  kicker: string
  name: string
  line: string
  bars: MiniBar[]
  chartLabel: string
  goal?: { value: number; label: string }
  legend: { solid?: string; projected?: string; goal?: string }
  /** shown in place of the chart when there is none (no balance record) */
  noChart?: string
  rows: { k: string; v: string; strong?: boolean }[]
  editLabel: string
}
export type StatusTone = 'muted' | 'ok' | 'warn' | 'bad'
