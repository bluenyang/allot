// Pure helpers of the Living, Savings and Investment pages (spec 013 S-1..S-4, S-7): the status line under
// a list, the percent ↔ ratio of an item, the chips that fill a free-text field, the "언제부터" choice and
// the preview of a total change. No store, no messages: the pages turn the codes into text.
// Tested without a database (tests/unit/budget-page.test.ts).
import type { Phase } from '../data/types.ts'
import type { GroupMonth } from '../distribution/groups.ts'

export type SumStatus =
  | { code: 'living' }
  | { code: 'noTarget' }
  | { code: 'noPhase' }
  | { code: 'same'; ratio: boolean }
  | { code: 'under'; amount: number }
  | { code: 'over'; amount: number }
  | { code: 'ratioUnder'; pct: number; rest: number }
  | { code: 'ratioOver'; pct: number; over: number }

/** A ratio as a percent with at most 2 decimals (0.3333 → 33.33). */
export const pctOf = (ratio: number) => Math.round(ratio * 1_000_000) / 10_000

/**
 * The status of a Savings / Investment month (S-3, as the canvas words it): amount split = the target gets the
 * items added up, so it always matches; ratio split = a ratio sum other than 100% leaves the rest in the remainder
 * (or goes over); at 100% the rounding to 1,000 may leave a little under or over. It never blocks a save.
 */
export function sumStatus(g: GroupMonth, phase: Phase | null): SumStatus {
  if (!g.target) return { code: 'noTarget' }
  if (g.mode === 'amount') return { code: 'same', ratio: false }
  if (!phase) return { code: 'noPhase' }
  const pct = pctOf(g.ratioSum)
  if (pct < 100) return { code: 'ratioUnder', pct, rest: Math.round((100 - pct) * 100) / 100 }
  if (pct > 100) return { code: 'ratioOver', pct, over: Math.round((pct - 100) * 100) / 100 }
  const diff = g.total - g.sum
  if (diff === 0) return { code: 'same', ratio: true }
  return diff > 0 ? { code: 'under', amount: diff } : { code: 'over', amount: -diff }
}

/**
 * The stored ratio of a percent typed in the editor: percent / 100, keeping at most 2 decimals of the percent
 * (4 of the ratio, as numeric(5,4) stores it). Empty stays null. Nothing else is refused here: a ratio the API
 * does not take (over 100%, below 0) goes to the API, which answers why.
 */
export function ratioOfPercent(p: number | '' | null | undefined): number | null {
  if (p === '' || p === null || p === undefined || !Number.isFinite(p)) return null
  const r = Math.round(p * 100) / 10_000
  return r === 0 ? 0 : r // no -0
}
/** The percent shown for a stored ratio ('' for none). */
export const percentOfRatio = (r: number | null | undefined): number | '' =>
  r === null || r === undefined ? '' : pctOf(r)

/** An item's monthly amount in the ratio split: the total × the ratio, rounded to the nearest 1,000 (as `groupAt`). */
export const ratioAmount = (total: number, ratio: number | null | undefined) =>
  Math.round((total * (ratio ?? 0)) / 1000) * 1000
