import { addYm } from '../calendar/dates.ts'
import { ctxOf, ymOfDate } from '../calendar/month-context.ts'
import type { Account, Balance } from '../data/types.ts'
import type { AccountState } from '../money/state.ts'
import { movesIn } from './moves.ts'

/** The last balance record of an account (latest date; on the same date, the later one). */
export function lastBalance(balances: Balance[], accountId: string): Balance | null {
  let last: Balance | null = null
  for (const b of balances)
    if (b.accountId === accountId && (!last || b.date >= last.date)) last = b
  return last
}

export interface ProjectedMonth {
  ym: string
  inflow: number
  outflow: number
  end: number
}

/**
 * The balance of an account month by month (S-6), no interest: from its last record, every movement dated
 * after the record. Months `from` .. `from` + `months` − 1 are returned; null without a record.
 * The months are the ones of the state's basis (spec 018 S-3: its settings and cards, with the holidays `off`); the
 * record belongs to the month whose period holds its date.
 */
export function projectAccount(
  acc: Account,
  st: AccountState,
  off: ReadonlySet<string>,
  from: string,
  months = 12,
): ProjectedMonth[] | null {
  const rec = lastBalance(st.balances, acc.id)
  if (!rec) return null
  const ctx = ctxOf(st, off)
  const recYm = ymOfDate(rec.date, ctx)
  let bal = rec.amount
  const out: ProjectedMonth[] = []
  const start = recYm < from ? recYm : from
  const last = addYm(from, months - 1)
  for (let ym = start; ym <= last; ym = addYm(ym, 1)) {
    let inflow = 0
    let outflow = 0
    if (ym >= recYm) {
      for (const mv of movesIn(acc, st, ym, off, ctx)) {
        if (mv.date <= rec.date) continue
        if (mv.amount >= 0) inflow += mv.amount
        else outflow -= mv.amount
      }
    }
    bal += inflow - outflow
    if (ym >= from) out.push({ ym, inflow, outflow, end: bal })
  }
  return out
}

/**
 * The balance of `acc` at the end of month `ym` (spec 026 R-2, D-2): from the last record written in that month's period
 * or before, counted as `projectAccount` counts it (so the account sheet's forecast and this agree from the record on);
 * with no such record (none at all, or only ones written after the month), from 0 at the month's start plus every
 * movement of the month (the user, 2026-12-10: "잔액 기록이 없음 = 잔고를 0으로 봄"). A later record does not reach back.
 */
export function monthEndBalance(
  acc: Account,
  st: AccountState,
  off: ReadonlySet<string>,
  ym: string,
): number {
  const ctx = ctxOf(st, off)
  const upTo = st.balances.filter((b) => b.accountId === acc.id && ymOfDate(b.date, ctx) <= ym)
  if (upTo.length) return projectAccount(acc, { ...st, balances: upTo }, off, ym, 1)?.[0]?.end ?? 0
  return movesIn(acc, st, ym, off, ctx).reduce((s, mv) => s + mv.amount, 0)
}

/** The first month the projected balance reaches the goal (S-7): the record's month if it already does; null if not within 50 years or without a goal or a record. */
export function goalMonth(acc: Account, st: AccountState, off: ReadonlySet<string>): string | null {
  const rec = lastBalance(st.balances, acc.id)
  if (acc.goal === null || acc.goal === undefined || !rec) return null
  const recYm = ymOfDate(rec.date, ctxOf(st, off))
  if (rec.amount >= acc.goal) return recYm
  const rows = projectAccount(acc, st, off, recYm, 600) ?? []
  return rows.find((r) => r.end >= acc.goal!)?.ym ?? null
}

/** The goal month if it is `until` or earlier: projects only up to `until`, so the badge does not work out decades (review 1 F-15). */
export function goalMonthBy(
  acc: Account,
  st: AccountState,
  off: ReadonlySet<string>,
  until: string,
): string | null {
  const rec = lastBalance(st.balances, acc.id)
  if (acc.goal === null || acc.goal === undefined || !rec) return null
  const from = ymOfDate(rec.date, ctxOf(st, off))
  if (rec.amount >= acc.goal) return from <= until ? from : null
  if (from > until) return null
  let n = 1
  for (let ym = from; ym < until; ym = addYm(ym, 1)) n++
  return (projectAccount(acc, st, off, from, n) ?? []).find((r) => r.end >= acc.goal!)?.ym ?? null
}
