// spec 029: the two balance-record notices — an account whose last record is old (R-1, D-1) and an account whose card
// bill left the day before or earlier with no record since (R-3, D-3). Pure; `buildNotices` reads them.
import { addYm } from '../calendar/dates.ts'
import { ctxOf, ymOfDate } from '../calendar/month-context.ts'
import { monthDay, shiftOf } from '../calendar/shifts.ts'
import type { Account, Balance, Card, Settings, Subscription } from '../data/types.ts'
import type { AccountState } from '../money/state.ts'
import { billingDayOf } from '../spending/billing.ts'
import { lastBalance } from './projection.ts'

/** The days before a balance record is old when the settings name none (spec 029 D-2). */
export const BALANCE_STALE_DAYS = 35

/** The latest date of an account's balance records, or null without one. */
export const lastRecord = (accountId: string, balances: Balance[]): string | null =>
  lastBalance(balances, accountId)?.date ?? null

/**
 * The latest billing day strictly before `today` of the cards account `acc` pays (spec 029 D-3), or null when it pays
 * none. Each card's billing day (its own, else the settings') in the two months before, this and the next calendar
 * month of `today`, moved by the billing rule: a "before" rule can move the next month's day into this month, and an
 * "after" rule the previous month's day into this one on or after today, so the latest bill before today is then two
 * months back (review I-1). Whether a bill was charged that day does not matter.
 */
export function lastBillDay(
  acc: Pick<Account, 'id'>,
  cards: readonly Pick<Card, 'accountId' | 'billingDay'>[],
  s: Pick<Settings, 'billingDay' | 'billingShift'>,
  off: ReadonlySet<string>,
  today: string,
): string | null {
  const ym = today.slice(0, 7)
  const shift = shiftOf(s, 'billing')
  let last: string | null = null
  for (const card of cards) {
    if (card.accountId !== acc.id) continue
    const day = billingDayOf(card, s)
    for (const k of [-2, -1, 0, 1]) {
      const at = monthDay(addYm(ym, k), day, shift, off).date
      if (at < today && (!last || at > last)) last = at
    }
  }
  return last
}

/** Does account `acc` pay a card bill or a subscription that is not cancelled (straight from it, or with a card it pays)? */
function paysOut(
  acc: Pick<Account, 'id'>,
  cards: readonly Pick<Card, 'id' | 'accountId'>[],
  subs: readonly Pick<Subscription, 'status' | 'cardId' | 'accountId'>[],
): boolean {
  const own = new Set(cards.filter((c) => c.accountId === acc.id).map((c) => c.id))
  if (own.size) return true
  return subs.some(
    (s) =>
      s.status !== 'cancelled' && (s.accountId === acc.id || (!!s.cardId && own.has(s.cardId))),
  )
}

/**
 * A stopped account that no money leaves any more (spec 029 R-1): stopped (`stopFrom` on or before month `ym`, the month
 * of the user's basis that holds today) and paying no card and no subscription. Its last record stays right.
 */
export function quietStopped(
  acc: Pick<Account, 'id' | 'stopFrom'>,
  st: Pick<AccountState, 'cards' | 'subscriptions'>,
  ym: string,
): boolean {
  if (!acc.stopFrom || acc.stopFrom > ym) return false
  return !paysOut(acc, st.cards, st.subscriptions)
}

export type BalanceNotice =
  | { kind: 'balanceStale'; accountId: string; name: string; lastDate: string; days: number }
  | {
      kind: 'balanceAfterBill'
      accountId: string
      name: string
      billDate: string
      lastDate: string
    }

/**
 * The balance-record notices on `today` (spec 029 R-1, R-3), one at most per account, in the account list's order. None
 * when the settings' `balanceStaleDays` is 0, for an account without a record, and for a quiet stopped one. A card bill
 * the day before or earlier with no record on or after it gives `balanceAfterBill`, which takes the place of
 * `balanceStale` (D-3); else a last record `balanceStaleDays` days old or older gives `balanceStale`.
 */
export function balanceNotices(
  st: AccountState,
  today: string,
  off: ReadonlySet<string>,
  daysBetween: (from: string, to: string) => number,
): BalanceNotice[] {
  const limit = st.settings.balanceStaleDays ?? BALANCE_STALE_DAYS
  if (limit <= 0) return []
  const ym = ymOfDate(today, ctxOf(st, off))
  const out: BalanceNotice[] = []
  for (const a of st.accounts) {
    const lastDate = lastRecord(a.id, st.balances)
    if (!lastDate || quietStopped(a, st, ym)) continue
    const bill = lastBillDay(a, st.cards, st.settings, off, today)
    if (bill && lastDate < bill) {
      out.push({
        kind: 'balanceAfterBill',
        accountId: a.id,
        name: a.name,
        billDate: bill,
        lastDate,
      })
      continue
    }
    const days = daysBetween(lastDate, today)
    if (days >= limit)
      out.push({ kind: 'balanceStale', accountId: a.id, name: a.name, lastDate, days })
  }
  return out
}
