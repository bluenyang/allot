import {
  monthPlan,
  addYm,
  ctxOf,
  monthMoney,
  periodOf,
  roundYm,
  ymd,
  ymOfDate,
  type AccountState,
  type MonthCtx,
  type MonthDate,
} from '@allot/core/calc'
import type {
  ActualAmount,
  Account,
  AccountTransfer,
  AllocationTarget,
  Balance,
  Card,
  CheckItem,
  Debt,
  ForeignCurrency,
  HolidaySet,
  IncomeExtra,
  IncomeItem,
  IncomeReceipt,
  Living,
  LivingItem,
  MonthAdjust,
  OutgoCard,
  Phase,
  PlanChange,
  PlanEvent,
  RemainderSplit,
  ScheduleItem,
  Settings,
  Spending,
  Subscription,
} from '@allot/core/data/types'
import { enabledSets, holidaysIn } from '@allot/core/holidays'

/** The part of GET /api/state the tools read. */
export interface Data {
  settings: Settings
  living: Living
  targets: AllocationTarget[]
  subscriptions: Subscription[]
  planChanges: PlanChange[]
  phases: Phase[]
  events: PlanEvent[]
  checks: CheckItem[]
  accounts: Account[]
  debts: Debt[]
  remainderSplit: RemainderSplit[]
  holidaySets: HolidaySet[]
  /** one-off spendings with their rounds (spec 011); absent = none */
  spendings?: Spending[]
  /** living items (spec 013 S-2); when present they make the living total, else the old `living` row does */
  livingItems?: LivingItem[]
  /** balance records (spec 013 S-6); absent = none */
  balances?: Balance[]
  /** cards (spec 013 S-13); absent = none */
  cards?: Card[]
  /** one month's amounts of targets (spec 013 S-14); absent = none */
  monthAdjusts?: MonthAdjust[]
  /** foreign currencies other than USD (spec 013 S-23); absent = none */
  currencies?: ForeignCurrency[]
  /** the user's own monthly dates (spec 013 S-22); absent = none */
  schedules?: ScheduleItem[]
  /** the display settings: their time zone is the user's "today" (spec 013 S-22) */
  preferences?: { timezone?: string }
  /** regular incomes, the money received for them and money that came in once (spec 014 S-2–S-4); absent = none */
  incomes?: IncomeItem[]
  incomeReceipts?: IncomeReceipt[]
  incomeExtras?: IncomeExtra[]
  /** regular transfers between two accounts (spec 019 S-8); absent = none */
  transfers?: AccountTransfer[]
  /** the outgo cards of the money flow (spec 019 S-35); absent = none */
  outgoCards?: OutgoCard[]
  /** what was really paid (spec 020 D-1); absent = none */
  actuals?: ActualAmount[]
}

export const krw = (n: number) => Math.round(n)
const firstOf = (ym: string) => `${ym}-01`

/** Holiday dates around a span of months: a monthly date moves up to 31 days, so two months before and after (as the dashboard does). */
export function offDays(d: Data, firstYm: string, lastYm: string): Set<string> {
  return new Set(
    holidaysIn(
      enabledSets(d.holidaySets),
      firstOf(addYm(firstYm, -2)),
      firstOf(addYm(lastYm, 3)),
    ).map((h) => h.date),
  )
}

// ---------- what a month is (spec 018 S-3) ----------
/**
 * The user's month basis with the holidays around months `firstYm` .. `lastYm` (names or calendar months: the two months
 * before and the three after that `offDays` adds cover a period that starts in the month before its name).
 */
export const basisOf = (d: Data, firstYm: string, lastYm: string = firstYm): MonthCtx =>
  ctxOf(d, offDays(d, firstYm, lastYm))
/** The dates of a month, both included: what `month` stands for in an answer. */
export const periodView = (ym: string, ctx: MonthCtx) => {
  const p = periodOf(ym, ctx)
  return { from: p.start, to: p.end }
}
/** The month that holds `date` (YYYY-MM-DD) by the user's basis. */
export function monthOfDate(d: Data, date: string): string {
  const own = date.slice(0, 7)
  return ymOfDate(date, basisOf(d, own))
}
/** This month: the month of the user's basis that holds `now` — the default month of every tool. */
export const thisMonth = (d: Data, now: Date): string => monthOfDate(d, ymd(now))
/** The month's money (calc monthMoney) by the user's basis, with the holidays the month needs. */
export const moneyOf = (d: Data, ym: string) => monthMoney(d, ym, { ctx: basisOf(d, ym) })

/**
 * The months whose left over counts subscription `subId`'s charges of month `ym` (spec 020 Q-7, review 1 F-1): the ones
 * where the month's plan takes them off the left over (`payOut`: charged straight from the account the salary comes
 * into, or with a card it pays, while no transfer fills it — a card's charge in the month of its bill). Empty for any
 * other subscription: its difference stays in the account it leaves (D-3). The months `ym` .. `ym` + 3 are looked at,
 * as a bill comes at most a usage period and a billing cycle after its charge.
 */
export function subLeftOverMonths(d: Data, subId: string, ym: string): string[] {
  const out: string[] = []
  for (let m = ym; m <= addYm(ym, 3); m = addYm(m, 1)) {
    const ctx = basisOf(d, addYm(m, -1), addYm(m, 1))
    const items = monthPlan(d, m, ctx).payOut.items
    if (items.some((i) => i.kind === 'sub' && i.id === subId && ymOfDate(i.date, ctx) === ym))
      out.push(m)
  }
  return out
}

/**
 * The month that counts round `no` of spending `spendingId` (calc `roundYm`; spec 018 S-5), by the user's month basis;
 * null when the spending or the round is not there.
 */
export function roundMonth(d: Data, spendingId: string, no: number): string | null {
  const sp = (d.spendings ?? []).find((x) => x.id === spendingId)
  const r = sp?.rounds.find((x) => x.no === no)
  if (!sp || !r) return null
  const m = r.date.slice(0, 7)
  return roundYm(sp, r, basisOf(d, addYm(m, -1), addYm(m, 1)))
}

/** The settings' pay account (spec 019 S-10) by id and name; null when none is named (or it is gone). */
export const payAccountView = (d: Data) => {
  const a = d.settings.payAccountId
    ? d.accounts.find((x) => x.id === d.settings.payAccountId)
    : undefined
  return a ? { id: a.id, name: a.name } : null
}
/** A regular transfer as the tools show it (spec 019 S-8): both accounts by id and name. */
export const transferView = (d: Data, x: AccountTransfer) => ({
  id: x.id,
  name: x.name,
  fromAccountId: x.fromAccountId,
  fromAccount: d.accounts.find((a) => a.id === x.fromAccountId)?.name ?? null,
  toAccountId: x.toAccountId,
  toAccount: d.accounts.find((a) => a.id === x.toAccountId)?.name ?? null,
  amountKrw: krw(x.amount),
  day: x.day,
  fromYm: x.fromYm,
  stopYm: x.stopYm,
  shift: x.shift ?? 'none',
  ...(x.note ? { note: x.note } : {}),
  ...(x.icon ? { icon: x.icon } : {}),
})
export const dateOf = (m: MonthDate) => ({
  date: m.date,
  nominal: m.nominal,
  shifted: m.shifted,
  ...(m.unresolved ? { unresolved: true } : {}),
})

export const phaseList = (amounts: Record<string, number> | undefined) =>
  Object.entries(amounts ?? {}).map(([phaseId, amount]) => ({ phaseId, amountKrw: krw(amount) }))

/** What list_accounts computes with: the state with its balance records and cards. */
export const accountState = (d: Data): AccountState => ({
  ...d,
  balances: d.balances ?? [],
  cards: d.cards ?? [],
})
