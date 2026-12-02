// 수입 (0.1.10 UI rebuild of spec 014 S-2–S-4, spec 020 R-5): what the old page worked out inline — the month's
// confirmed and still-expected sums and the counts beside them, the receipts of one line, the last day written among
// them, the six months of what came in against what was expected, and the day a new 기타 수입 starts on. Pure: the
// store and the month come in as arguments; the money is incomeAt's.
import type { IncomeReceipt } from '../data/types'
import { addYm, incomeAt, ymRange } from './calc'

type MonthIncome = Pick<ReturnType<typeof incomeAt>, 'rows' | 'extras' | 'extraSum'>

/** The head's numbers beside incomeAt's: confirmed (received + once-only) and still expected, and the counts. */
export function incomeFigures(at: MonthIncome) {
  const got = at.rows.reduce((a, r) => a + (r.received ?? 0), 0) + at.extraSum
  const est = at.rows.reduce((a, r) => a + (r.received === null ? r.expected : 0), 0)
  return {
    got,
    est,
    /** regular lines with something expected this month (the salary included) */
    regular: at.rows.filter((r) => r.expected > 0).length,
    /** lines with something received */
    confirmed: at.rows.filter((r) => r.received !== null).length,
    /** lines expected and not received yet */
    waiting: at.rows.filter((r) => r.received === null && r.expected > 0).length,
    extras: at.extras.length,
  }
}

/** The receipts written for one line (`itemId` null = the salary) in month `ym`, in the order they were written. */
export const receiptsOf = (st: { incomeReceipts?: readonly IncomeReceipt[] }, itemId: string | null, ym: string): IncomeReceipt[] =>
  (st.incomeReceipts ?? []).filter((r) => r.itemId === itemId && r.ym === ym)

/** The latest date written among receipts (null when none has a date). */
export const lastDate = (rs: readonly Pick<IncomeReceipt, 'date'>[]): string | null =>
  rs.map((r) => r.date).filter((d): d is string => !!d).sort().at(-1) ?? null

/** The `n` months up to `ym` (the last one): what was expected, what counts as in, and the difference. */
export function incomeHistory(st: Parameters<typeof incomeAt>[0], ym: string, n = 6): { ym: string; expected: number; total: number; diff: number }[] {
  return ymRange(addYm(ym, -(n - 1)), n).map((m) => {
    const x = incomeAt(st, m)
    return { ym: m, expected: x.expected, total: x.total, diff: x.diff }
  })
}

/** The day a new 기타 수입 starts on: today when the month shown is this month, else the first day of its period. */
export const newExtraDate = (ym: string, thisYm: string, today: string, periodStart: string): string => (ym === thisYm ? today : periodStart)
