import { DAY, addMonths, addYm, dayPlus, parseDate, ymd } from '../calendar/dates.ts'
import { monthDay, shiftOf } from '../calendar/shifts.ts'
import type {
  Currency,
  PayBy,
  Settings,
  SpendHow,
  SpendInterval,
  Spending,
  SpendingRound,
} from '../data/types.ts'
import { billingDayOf, cardBillYm, payDayFrom } from './billing.ts'

export interface SpendInput {
  bought: string // YYYY-MM-DD
  how: SpendHow
  payBy: PayBy
  count: number // 1..60
  /** the KRW principal (spendingKrw) */
  principal: number
  /** total fee in KRW; only a card installment carries one */
  fee?: number
  interval?: SpendInterval | null
  /** split: the first date (default `bought`) */
  first?: string
  /** split with interval 'custom': one date per round */
  dates?: string[]
  /** card: the card's billing day (S-13); default the settings' one */
  billingDay?: number | null
  /** card: the first day of the card's usage period (spec 018 S-2); empty = billed the month after the purchase */
  usageFrom?: number | null
  /** buffer use: the first refill date (S-8); the next ones are the pay days after it */
  refillFrom?: string
}

/** The KRW principal of a spending: USD = amount × rate × (1 + buffer%), rounded to the won (S-3). */
export function spendingKrw(
  amount: number,
  currency: Currency,
  s: Pick<Settings, 'fxRate' | 'fxBuffer'>,
): number {
  return currency !== 'KRW' ? Math.round(amount * s.fxRate * (1 + s.fxBuffer / 100)) : amount
}

/**
 * Rounds of a spending (S-4): total = principal + fee, each ⌊total ÷ n ÷ 10⌋ × 10, the last takes the rest.
 * A buffer use (spec 013 S-8) has no fee; its rounds are the refills: the first on `refillFrom`, then the pay day of each month after.
 * A card's rounds are its billing dates: the first is the bill of the purchase (`cardBillYm`, spec 018 S-2).
 */
export function planRounds(
  input: SpendInput,
  s: Settings,
  off: ReadonlySet<string>,
): SpendingRound[] {
  const { how, payBy } = input
  const n = how === 'lump' ? 1 : input.count
  if (!Number.isInteger(n) || n < 1 || n > 60)
    throw new RangeError(`rounds must be 1..60, got ${n}`)
  const fee = how === 'installment' && payBy === 'card' ? (input.fee ?? 0) : 0
  const total = input.principal + fee
  const each = Math.floor(total / n / 10) * 10
  const amounts = Array.from({ length: n }, (_, i) => (i === n - 1 ? total - each * (n - 1) : each))
  let dates: string[]
  if (how === 'buffer') {
    const first = input.refillFrom ?? payDayFrom(input.bought, s, off)
    // the refills are pay days: the pay day's rule. Like the billing dates below they are a run of dates, one in each
    // calendar month, the same on every month basis (spec 018 S-3): which month a round counts in is decided when it is summed
    dates = Array.from({ length: n }, (_, i) =>
      i === 0
        ? first
        : monthDay(addYm(first.slice(0, 7), i), s.payDay, shiftOf(s, 'pay'), off).date,
    )
  } else if (how === 'split') {
    const first = input.first ?? input.bought
    if (input.interval === 'custom') {
      if (!input.dates || input.dates.length !== n)
        throw new RangeError(`custom dates must have ${n} entries`)
      dates = [...input.dates]
    } else if (input.interval === 'biweekly') {
      dates = Array.from({ length: n }, (_, i) => ymd(dayPlus(parseDate(first), 14 * i)))
    } else {
      dates = Array.from({ length: n }, (_, i) => ymd(addMonths(parseDate(first), i)))
    }
  } else if (payBy === 'card') {
    // the first round is the bill that follows the purchase's usage period (spec 018 S-2), then one billing date a month
    const from = cardBillYm(input.bought, input, s)
    const day = billingDayOf(input, s)
    // card rounds are billing dates: the billing rule, also for a card's own billing day
    dates = Array.from(
      { length: n },
      (_, i) => monthDay(addYm(from, i), day, shiftOf(s, 'billing'), off).date,
    )
  } else {
    dates = Array.from({ length: n }, () => input.bought)
  }
  return amounts.map((amount, i) => ({
    no: i + 1,
    date: dates[i]!,
    amount,
    state: 'left' as const,
    edited: false,
  }))
}

/** Early payoff (S-6): every left round is merged into one new left round on `date` (the sum, or `amount`). Paid rounds stay. */
export function payOffEarly(
  rounds: SpendingRound[],
  date: string,
  amount?: number,
): SpendingRound[] {
  const left = rounds.filter((r) => r.state === 'left')
  if (!left.length) return rounds.map((r) => ({ ...r }))
  // The rounds still to count add up to at most ROUND_MAX (server rule), so the sum fits one round; an `amount` the user types is checked by the server.
  const sum = left.reduce((a, r) => a + r.amount, 0)
  const no = Math.max(...rounds.map((r) => r.no)) + 1
  return [
    ...rounds.map((r) => (r.state === 'left' ? { ...r, state: 'merged' as const } : { ...r })),
    { no, date, amount: amount ?? sum, state: 'left' as const, edited: false },
  ]
}

/** Rounds that count in the month sums: not merged; a cancelled spending keeps only its paid rounds (S-5). */
export function liveRounds(
  spendings: readonly Spending[],
): { spending: Spending; round: SpendingRound }[] {
  const out: { spending: Spending; round: SpendingRound }[] = []
  for (const spending of spendings)
    for (const round of spending.rounds) {
      if (round.state === 'merged') continue
      if (spending.cancelled && round.state === 'left') continue
      out.push({ spending, round })
    }
  return out
}

export interface SpendDue {
  date: Date
  spending: Spending
  round: SpendingRound
  krw: number
  dday: number
}
/**
 * The rounds still to pay (left, not cancelled) from `from` through `from` + `days` (both inclusive, local dates), by date (spec 011 S-8):
 * what the home's upcoming payments and the schedule calendar show next to the subscription charges.
 */
export function upcomingSpendRounds(spendings: Spending[], from: Date, days: number): SpendDue[] {
  const lo = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  const end = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days)
  const out: SpendDue[] = []
  for (const { spending, round } of liveRounds(spendings)) {
    if (round.state !== 'left' || !/^\d{4}-\d{2}-\d{2}$/.test(round.date)) continue
    const d = parseDate(round.date)
    if (d >= lo && d <= end)
      out.push({
        date: d,
        spending,
        round,
        krw: round.amount,
        dday: Math.round((d.getTime() - lo.getTime()) / DAY),
      })
  }
  return out.sort(
    (a, b) =>
      a.date.getTime() - b.date.getTime() ||
      a.spending.name.localeCompare(b.spending.name) ||
      a.round.no - b.round.no,
  )
}
