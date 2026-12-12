import { addYm } from '../calendar/dates.ts'
import { ctxOf, periodOf, ymOfDate } from '../calendar/month-context.ts'
import type { Account } from '../data/types.ts'
import type { AccountState, Move } from '../money/state.ts'
import { movesIn } from './moves.ts'

/**
 * The next bill an account pays for its cards: its date, what the cards' bills take that day, what the account holds just
 * before, and whether that balance counts from a balance record (`recorded`).
 */
export interface NextBill {
  date: string
  need: number
  have: number
  recorded: boolean
}

/**
 * The next bill of the cards an account pays (spec 027 R-2, D-2), or null when nothing is billed to it from `today` to the
 * end of the month after next.
 * - date: the earliest day on or after today on which a bill of its cards leaves it (`Move.bill`: card rounds, the
 *   subscriptions charged to the card, a buffer use's payment — each on its own date as saved; the user, 2026-12-13:
 *   "청구가 있는 날 중 가장 이른 날");
 * - need: what those bills take that day;
 * - have: the balance just before them — from the last balance record written before that day, counting every movement
 *   after it up to that day (that day's money in included, its bills not); with no such record, from 0 at the start of
 *   the bill's month (spec 026's rule), and `recorded` is false (the user, 2026-12-13: no notice then).
 */
export function nextBill(
  acc: Account,
  st: AccountState,
  off: ReadonlySet<string>,
  today: string,
): NextBill | null {
  const ids = new Set(st.cards.filter((c) => c.accountId === acc.id).map((c) => c.id))
  if (!ids.size) return null
  const ctx = ctxOf(st, off)
  const ym0 = ymOfDate(today, ctx)
  const cache = new Map<string, Move[]>()
  const moves = (ym: string) => {
    let m = cache.get(ym)
    if (!m) cache.set(ym, (m = movesIn(acc, st, ym, off, ctx)))
    return m
  }
  const isBill = (m: Move) => !!m.bill && ids.has(m.bill)
  // the earliest day with a bill, from today to the end of the month after next
  let date: string | null = null
  for (let ym = ym0; ym <= addYm(ym0, 2) && !date; ym = addYm(ym, 1))
    for (const m of moves(ym))
      if (isBill(m) && m.amount < 0 && m.date >= today && (!date || m.date < date)) date = m.date
  if (!date) return null
  const billYm = ymOfDate(date, ctx)
  const need = moves(billYm)
    .filter((m) => m.date === date && isBill(m))
    .reduce((s, m) => s - m.amount, 0)
  let rec: { date: string; amount: number } | null = null
  for (const b of st.balances)
    if (b.accountId === acc.id && b.date < date && (!rec || b.date >= rec.date)) rec = b
  const start = rec ? ymOfDate(rec.date, ctx) : billYm
  const periodStart = periodOf(billYm, ctx).start
  let have = rec ? rec.amount : 0
  for (let ym = start; ym <= billYm; ym = addYm(ym, 1))
    for (const m of moves(ym)) {
      if (m.date > date || (m.date === date && isBill(m))) continue
      if (rec ? m.date <= rec.date : m.date < periodStart) continue
      have += m.amount
    }
  return { date, need, have, recorded: !!rec }
}
