// A KPI tile's small drawing (StatTile `meter` · `bars`, rc.3): the shapes the budget pages give the tiles that have no
// months to draw, so no tile looks empty.
import type { TileBars, TileMeter } from '../components/ui/StatTile.vue'
import { t } from '../i18n'
import { fmtMoney } from './display'

const DAY = 86_400_000
const pct = (v: number, max: number) => `${Math.round((v / max) * 100)}%`
/** A date (or YYYY-MM-DD) as its local midnight, in ms. */
const day = (d: Date | string) => {
  if (typeof d !== 'string') return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const [y, m, dd] = d.slice(0, 10).split('-').map(Number)
  return new Date(y!, m! - 1, dd!).getTime()
}

/** A part of a whole as a bar: `value` of `max`, captioned with its percent; `max` 0 = nothing to measure. */
export const partMeter = (value: number, max: number, label: string): TileMeter => ({
  value,
  max,
  label,
  caption: max > 0 ? pct(value, max) : undefined,
})

/** The days from the last transfer to the next one, the bar filling as the next comes near; captioned D-n. */
export function daysMeter(prev: Date | string, next: Date | string, today: Date): TileMeter {
  const span = Math.max(1, Math.round((day(next) - day(prev)) / DAY))
  const left = Math.max(0, Math.round((day(next) - day(today)) / DAY))
  return {
    value: span - Math.min(span, left),
    max: span,
    label: t('kit.tileDaysLabel', { n: left }),
    caption: t('kit.tileDays', { n: left }),
  }
}

/** One bar per named amount (an item, a month), each with its name and amount as its tooltip. */
export const amountBars = (
  rows: readonly { name: string; v: number }[],
  label: string,
): TileBars => ({
  label: `${label}: ${rows.map((r) => `${r.name} ${fmtMoney(r.v)}`).join(', ')}`,
  values: rows.map((r) => ({ v: r.v, tip: `${r.name} ${fmtMoney(r.v)}` })),
})
