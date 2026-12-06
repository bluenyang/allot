// The 지출 page's month figures (spec 022 R-4, R-7; the design's "이달 빠짐" card and "확인할 것" list), read from the
// month's lines (`monthActuals`): every subscription charged in the month's period and every spending round the month
// counts, each with its expected amount and what was really paid. Pure: no store, no sums of the calc redone — a line
// counts by what it is (확인됨: the actual, else the expected amount).
import type { ActualLine, RoundActual, SubActual } from '@allot/core/calc'

/** The lines of one month, as `monthActuals` gives them. */
export interface SpendLines {
  subs: readonly SubActual[]
  rounds: readonly RoundActual[]
}

export interface LineSum {
  n: number
  sum: number
}
export interface SpendSummary {
  /** lump sums (일반), every other spending's rounds (할부: card installments, splits, buffer refills), subscriptions (구독) */
  general: LineSum
  inst: LineSum
  subs: LineSum
  /** what the month's lines come to: the actual amount of a confirmed line, the expected amount of the others */
  total: number
  /** of `total`, the confirmed lines (확인됨) and the lines still at their expected amount (아직 예상) */
  confirmed: number
  expected: number
}

/** A line's amount as the month counts it: what was really paid once it is confirmed, else the expected amount. */
export const lineAmount = (l: ActualLine): number =>
  l.confirmed && l.actual !== null ? l.actual : l.expected

export function spendSummary(m: SpendLines): SpendSummary {
  const out: SpendSummary = {
    general: { n: 0, sum: 0 },
    inst: { n: 0, sum: 0 },
    subs: { n: 0, sum: 0 },
    total: 0,
    confirmed: 0,
    expected: 0,
  }
  const add = (to: LineSum, l: ActualLine) => {
    const v = lineAmount(l)
    to.n++
    to.sum += v
    out.total += v
    if (l.confirmed) out.confirmed += v
    else out.expected += v
  }
  for (const r of m.rounds) add(r.spending.how === 'lump' ? out.general : out.inst, r)
  for (const s of m.subs) add(out.subs, s)
  return out
}

/**
 * One thing to check on the month's spendings (확인할 것): a confirmed line whose actual amount differs from the expected
 * one (`diff`), or a line whose date has passed (on or before `today`) with nothing written down for it (`missing`).
 * A line with no expected amount is never missing. `date` is the charge's (a subscription's first charge in the period)
 * or the round's date.
 */
export type SpendCheck =
  | {
      kind: 'diff' | 'missing'
      key: string
      date: string
      name: string
      expected: number
      actual: number | null
      diff: number
      line: { kind: 'sub'; sub: SubActual }
    }
  | {
      kind: 'diff' | 'missing'
      key: string
      date: string
      name: string
      expected: number
      actual: number | null
      diff: number
      line: { kind: 'round'; round: RoundActual }
    }

/** The month's checks: the differences first, then the lines with nothing written down; each group by date, then name. */
export function spendChecks(m: SpendLines, today: string): SpendCheck[] {
  const out: SpendCheck[] = []
  const kindOf = (l: ActualLine, date: string): 'diff' | 'missing' | null => {
    if (l.confirmed) return l.record && l.diff !== 0 ? 'diff' : null
    return l.expected > 0 && date !== '' && date <= today ? 'missing' : null
  }
  for (const s of m.subs) {
    const date = [...s.dates].sort()[0] ?? ''
    const kind = kindOf(s, date)
    if (kind)
      out.push({
        kind,
        key: `sub-${s.sub.id}-${s.ym}`,
        date,
        name: s.sub.name,
        expected: s.expected,
        actual: s.actual,
        diff: s.diff,
        line: { kind: 'sub', sub: s },
      })
  }
  for (const r of m.rounds) {
    const kind = kindOf(r, r.round.date)
    if (kind)
      out.push({
        kind,
        key: `round-${r.spending.id}-${r.round.no}`,
        date: r.round.date,
        name: r.spending.name,
        expected: r.expected,
        actual: r.actual,
        diff: r.diff,
        line: { kind: 'round', round: r },
      })
  }
  const rank = (c: SpendCheck) => (c.kind === 'diff' ? 0 : 1)
  return out.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (a.date < b.date ? -1 : a.date > b.date ? 1 : a.name.localeCompare(b.name)),
  )
}
