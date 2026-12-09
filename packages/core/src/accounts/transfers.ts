import { CALENDAR, dayOn, type MonthCtx } from '../calendar/month-context.ts'
import type { MonthDate } from '../calendar/shifts.ts'
import type { Account, AccountTransfer } from '../data/types.ts'

/** A regular transfer of a month with its date (spec 019 S-8). */
export interface TransferOnDate {
  transfer: AccountTransfer
  at: MonthDate
}

/**
 * The regular transfers of the month named `ym` (spec 019 S-8, S-9), by date (the saved order on the same date): each one
 * whose months hold `ym` — from `fromYm` on, before `stopYm` (names, as an account's from and stop months) — and whose
 * two accounts are both still sending (an account's `stopFrom` stops its transfers from that month on). Its date is day
 * `day` inside the month's period (`dayOn`: past a month's end, its last day), moved by its own rule. The balance
 * projection, the accounts' month column, the calendar and the MCP tools read it.
 */
export function transfersIn(
  transfers: readonly AccountTransfer[],
  accounts: readonly Pick<Account, 'id' | 'stopFrom'>[],
  ym: string,
  ctx: MonthCtx = CALENDAR,
): TransferOnDate[] {
  const stopped = (id: string) => {
    const a = accounts.find((x) => x.id === id)
    return !!a?.stopFrom && ym >= a.stopFrom
  }
  return transfers
    .map((transfer, i) => ({ transfer, i }))
    .filter(
      ({ transfer: x }) =>
        ym >= x.fromYm &&
        (!x.stopYm || ym < x.stopYm) &&
        !stopped(x.fromAccountId) &&
        !stopped(x.toAccountId),
    )
    .map(({ transfer, i }) => ({
      transfer,
      at: dayOn(ym, transfer.day, transfer.shift ?? 'none', ctx),
      i,
    }))
    .sort((a, b) => (a.at.date < b.at.date ? -1 : a.at.date > b.at.date ? 1 : a.i - b.i))
    .map(({ transfer, at }) => ({ transfer, at }))
}
