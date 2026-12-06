import { addYm, lastBalance, maturityAmount, maturityOf, needsHolidays } from '@allot/core/calc'
import type { Account } from '@allot/core/data/types'

import { offDays } from '../../lib/holidays-lazy'
import type { State } from '../../lib/store'

// What MaturityTable (spec 013 S-15; spec 022 R-4) lists: the items whose term is readable (`maturityOf`), the holiday
// window their amounts count over, and the rows by maturity month.

export type MaturityRead = { a: Account; m: ReturnType<typeof maturityOf> }

export const readMaturity = (items: Account[]): MaturityRead[] =>
  items.map((a) => ({ a, m: maturityOf(a) }))

/** Holidays from the earliest balance record of a listed item to the month after the last maturity (none without a shift). */
export function maturityOff(read: MaturityRead[], now: string, st: State): ReadonlySet<string> {
  const listed = read.filter((x) => x.m)
  if (!listed.length || !needsHolidays(st.settings, st.schedules)) return new Set()
  let first = `${now}-01`
  let last = now
  for (const { a, m } of listed) {
    const rec = lastBalance(st.balances, a.id)
    if (rec && rec.date < first) first = rec.date
    if (m!.ym > last) last = m!.ym
  }
  return (
    offDays(st.holidaySets, `${addYm(first.slice(0, 7), -1)}-01`, `${addYm(last, 1)}-01`) ??
    new Set()
  )
}

export function maturityRows(
  read: MaturityRead[],
  now: string,
  st: State,
  off: ReadonlySet<string>,
) {
  return read
    .filter((x) => x.m)
    .map(({ a, m }) => {
      const got = maturityAmount(a, st, off, m!)
      return {
        id: a.id,
        name: a.name,
        ym: m!.ym,
        months: m!.months,
        amount: got.amount,
        projected: got.projected,
        state: m!.ym < now ? 'past' : m!.ym === now ? 'now' : '',
        stopped: !!a.stopFrom,
        after: a.afterMaturity?.trim() ?? '',
      }
    })
    .sort((x, y) => (x.ym < y.ym ? -1 : x.ym > y.ym ? 1 : 0))
}
