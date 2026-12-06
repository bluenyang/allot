import { addYm, incomeAt, ymRange } from '@allot/core/calc'
// 수입 (0.1.10 UI rebuild of spec 014 S-2–S-4, spec 020 R-5): what the old page worked out inline — the month's
// confirmed and still-expected sums and the counts beside them, the receipts of one line, the last day written among
// them, the six months of what came in against what was expected, and the day a new 기타 수입 starts on. Pure: the
// store and the month come in as arguments; the money is incomeAt's.
import type { IncomeReceipt } from '@allot/core/data/types'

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
export const receiptsOf = (
  st: { incomeReceipts?: readonly IncomeReceipt[] },
  itemId: string | null,
  ym: string,
): IncomeReceipt[] => (st.incomeReceipts ?? []).filter((r) => r.itemId === itemId && r.ym === ym)

/** The latest date written among receipts (null when none has a date). */
export const lastDate = (rs: readonly Pick<IncomeReceipt, 'date'>[]): string | null =>
  rs
    .map((r) => r.date)
    .filter((d): d is string => !!d)
    .sort()
    .at(-1) ?? null

/**
 * The `n` months up to `ym` (the last one): what was expected, what counts as in, and the difference; `written` when
 * something was written for the month (a receipt or a once-only income), else it still counts the expected amounts.
 */
export function incomeHistory(
  st: Parameters<typeof incomeAt>[0],
  ym: string,
  n = 6,
): { ym: string; expected: number; total: number; diff: number; written: boolean }[] {
  return ymRange(addYm(ym, -(n - 1)), n).map((m) => {
    const x = incomeAt(st, m)
    return {
      ym: m,
      expected: x.expected,
      total: x.total,
      diff: x.diff,
      written: x.rows.some((r) => r.received !== null) || x.extras.length > 0,
    }
  })
}

/** The day a new 기타 수입 starts on: today when the month shown is this month, else the first day of its period. */
export const newExtraDate = (
  ym: string,
  thisYm: string,
  today: string,
  periodStart: string,
): string => (ym === thisYm ? today : periodStart)

/** One line of the 받은 돈 table (spec 022 R-4): a regular line of month `ym` with its receipts. */
export interface LedgerLine {
  ym: string
  key: string
  /** null = the salary */
  itemId: string | null
  name: string | null
  day: number
  /** a yearly income's calendar date in the month (incomeAt's) */
  date?: string
  expected: number
  received: number | null
  receipts: IncomeReceipt[]
  /** the latest date written among its receipts */
  got: string | null
}

/**
 * The 받은 돈 table across months (spec 022 R-4): the `n` months up to `ym`, the newest first, each with incomeAt's lines
 * that expect something or had something written, and that month's once-only incomes.
 */
export function incomeLedger(st: Parameters<typeof incomeAt>[0], ym: string, n = 6) {
  return ymRange(addYm(ym, -(n - 1)), n)
    .reverse()
    .map((m) => {
      const at = incomeAt(st, m)
      const lines = monthLines(st, m).filter(isWritten)
      return { ym: m, lines, extras: at.extras }
    })
}

/** A line that expects something or has something written: the 받은 돈 table lists only these. */
export const isWritten = (l: Pick<LedgerLine, 'expected' | 'received'>) =>
  l.expected > 0 || l.received !== null

/**
 * Every regular line of month `ym` (incomeAt's rows) with its receipts, also one that expects ₩0 and has nothing written:
 * the table leaves that one out, but its 정기 수입 row still takes an actual amount (spec 020 R-5).
 */
export function monthLines(st: Parameters<typeof incomeAt>[0], ym: string): LedgerLine[] {
  return incomeAt(st, ym).rows.map((r) => {
    const itemId = r.key === 'salary' ? null : r.key
    const receipts = receiptsOf(st, itemId, ym)
    return {
      ym,
      key: r.key,
      itemId,
      name: r.name,
      day: r.day,
      ...(r.date ? { date: r.date } : {}),
      expected: r.expected,
      received: r.received,
      receipts,
      got: lastDate(receipts),
    }
  })
}

/**
 * The average difference of the months before the last one in `hist` that have something written (a receipt or a
 * once-only income; spec 022 R-4, 수입's "지난 N개월 평균 차이"), with how many months it counts; null when none has.
 */
export function averageDiff(
  hist: readonly { diff: number; written: boolean }[],
): { avg: number; n: number } | null {
  const past = hist.slice(0, -1).filter((h) => h.written)
  return past.length
    ? { avg: Math.round(past.reduce((a, h) => a + h.diff, 0) / past.length), n: past.length }
    : null
}
