import { addYm } from '../calendar/dates.ts'
import { ctxOf, dayIn, monthCtx, ymOfDate } from '../calendar/month-context.ts'
import type { Account, Card, Settings } from '../data/types.ts'
import type { AccountState } from '../money/state.ts'
import { movesIn } from './moves.ts'
import { goalMonthBy } from './projection.ts'

/**
 * What goes into an account in calendar year `year` (S-7): the planned transfers and refills of that year, plus the
 * money put in at once that the balance records of that year name (`deposit`; review 1 F-12, user: "잔액 기록에 '넣은 돈'
 * 표시" — a balance alone is not counted as paid in). The money that comes in for the card bills the account pays is
 * not put in: it leaves again with the bills (spec 018 S-6, review 3 F-4), so a paying account's yearly limit is not
 * used up by its cards.
 * The year stays the calendar year on every month basis (spec 018 S-3: the tax year is the calendar year). With the
 * calendar basis that is the twelve months named in the year, as before. With a card or pay basis a month's name and
 * its dates differ, so the movements are taken by their date: the twelve months and one on either side are looked
 * through, and what is dated in the year counts.
 */
export function yearContribution(
  acc: Account,
  st: AccountState,
  off: ReadonlySet<string>,
  year: number,
): number {
  return monthlyDeposits(acc, st, off, year).reduce((a, x) => a + x, 0)
}

/**
 * `yearContribution` month by month: what goes into the account in each calendar month of `year` (index 0 = January),
 * by the same rule. The 투자 · 저축 tile '올해 넣은 돈' and its monthly bars read it, so the tile, the rows, the aside and
 * the yearly limit count the same money — a regular transfer into the account included (the user, 2026-12-08).
 */
export function monthlyDeposits(
  acc: Account,
  st: AccountState,
  off: ReadonlySet<string>,
  year: number,
): number[] {
  const by = Array.from({ length: 12 }, () => 0)
  const add = (date: string, amount: number) => {
    if (date.slice(0, 4) === String(year)) by[Number(date.slice(5, 7)) - 1]! += amount
  }
  const ctx = ctxOf(st, off)
  if (ctx.basis === 'calendar') {
    for (let m = 1; m <= 12; m++) {
      const ym = `${year}-${String(m).padStart(2, '0')}`
      for (const mv of movesIn(acc, st, ym, off, ctx))
        if (mv.amount > 0 && !mv.through) by[m - 1]! += mv.amount
    }
  } else {
    for (let ym = `${year - 1}-12`; ym <= `${year + 1}-01`; ym = addYm(ym, 1)) {
      for (const mv of movesIn(acc, st, ym, off, ctx))
        if (mv.amount > 0 && !mv.through) add(mv.date, mv.amount)
    }
  }
  for (const r of st.balances) if (r.accountId === acc.id) add(r.date, r.deposit ?? 0)
  return by
}

export interface BufferGauge {
  buffer: number
  /** buffer-use principal not refilled yet (refills dated after `today`) */
  used: number
  left: number
}
/** The buffer of an account on `today` (S-8): its buffer, minus what buffer uses through its cards took and have not refilled yet. */
export function bufferGauge(
  acc: Account,
  st: Pick<AccountState, 'cards' | 'spendings'>,
  todayYmd: string,
  exceptId?: string,
): BufferGauge {
  const cards = new Set(st.cards.filter((c) => c.accountId === acc.id).map((c) => c.id))
  let used = 0
  for (const sp of st.spendings ?? []) {
    if (
      sp.how !== 'buffer' ||
      sp.cancelled ||
      !sp.cardId ||
      !cards.has(sp.cardId) ||
      sp.id === exceptId
    )
      continue
    for (const r of sp.rounds) if (r.state !== 'merged' && r.date > todayYmd) used += r.amount
  }
  const buffer = acc.buffer ?? 0
  return { buffer, used, left: buffer - used }
}

/**
 * The month a stop starts: this month when its transfer day is still to come, else the next one (S-7). "This month" is
 * the month of the basis that holds `today` (spec 018 S-3; `cards` for a card basis), and the transfer day the one
 * inside that month's period.
 */
export function nextTransferYm(
  todayYmd: string,
  s: Settings,
  off: ReadonlySet<string>,
  cards: readonly Pick<Card, 'id' | 'usageFrom'>[] = [],
): string {
  const ctx = monthCtx(s, cards, off)
  const transfer = (ym: string) => dayIn(ym, s.transferDay, 'transfer', ctx).date
  const ym = ymOfDate(todayYmd, ctx)
  if (transfer(ym) > todayYmd) return ym
  const next = addYm(ym, 1)
  // with a card or pay basis a transfer date moved off a weekend can come before its own period (spec 018, concern 4):
  // when the next month's has passed too, it is the month after
  return ctx.basis !== 'calendar' && transfer(next) <= todayYmd ? addYm(next, 1) : next
}

export interface GoalAlert {
  account: Account
  month: string
  stopFrom: string
}
/**
 * The goal cards of 대기 중인 변경 (S-7): an account with a goal whose projected balance has reached it by this
 * month, still sending (no stop), and whose goal the user has not chosen to keep sending past.
 */
export function goalAlerts(
  st: AccountState,
  todayYmd: string,
  off: ReadonlySet<string>,
): GoalAlert[] {
  const now = ymOfDate(todayYmd, ctxOf(st, off))
  const out: GoalAlert[] = []
  for (const a of st.accounts) {
    if (a.goal === null || a.goal === undefined || a.stopFrom || a.goalAck === a.goal) continue
    const month = goalMonthBy(a, st, off, now)
    // the next transfer month reads the same holidays as this month does (the state's own, else the caller's)
    if (month)
      out.push({
        account: a,
        month,
        stopFrom: nextTransferYm(todayYmd, st.settings, st.off ?? off, st.cards),
      })
  }
  return out
}
