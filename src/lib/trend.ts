// 작은 추이 (KPI tiles, 2026-12-06): a tile's months as one spark line under its number — the values, a label and a
// tooltip with each month, and from which point the months are expected (after this month). Shown only; no sum here.
import { addYm, ymRange } from '@allot/core/calc'

import { fmtMoney } from './display'
import { monthShort } from './format'

export interface Trend {
  values: number[]
  label: string
  tip: string
  from?: number
}

/** `count` months starting `before` months before `ym` (before 5, count 6 = the last six months up to `ym`). */
export const monthsAround = (ym: string, before: number, count = 6) =>
  ymRange(addYm(ym, -before), count)

/** The trend of `pts`; a month after `thisYm` is expected (dashed), `mark` follows its amount in the tooltip. */
export function trendOf(
  pts: readonly { ym: string; v: number }[],
  thisYm: string,
  mark: string,
): Trend {
  const rows = pts.map(
    ({ ym, v }) =>
      `${monthShort(Number(ym.slice(5)))} ${fmtMoney(v)}${ym > thisYm ? ` ${mark}` : ''}`,
  )
  const from = pts.findIndex(({ ym }) => ym > thisYm)
  return {
    values: pts.map((p) => p.v),
    label: rows.join(', '),
    tip: rows.join('\n'),
    ...(from < 0 ? {} : { from }),
  }
}
