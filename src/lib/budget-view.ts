import { pctOf } from '@allot/core/budget-page'
import { lastBalance } from '@allot/core/calc'
// Pure helpers of the rebuilt Living, Savings and Investment screens (spec 022 R-4, R-7; inventory B G8, G9): the
// Investment weights now (from the balance records) against the target weights, the nearest goal or maturity, and the
// CSV rows of a menu. No store, no messages: the pages give the labels and turn the codes into text.
// Tested without a database (tests/unit/budget-view.test.ts).
import type { Account, Balance, LivingItem, SplitMode } from '@allot/core/data/types'

import type { CsvCell } from './csv'

// ---------- 투자: 목표 비중 · 지금 비중 ----------
export interface WeightRow {
  id: string
  /** the item's share of the menu's recorded balances, in percent (1 decimal); null when any item has no record */
  now: number | null
  /** the item's share of the ratios (ratio split only), in percent (1 decimal); null in the amount split */
  target: number | null
}
export interface Weights {
  rows: WeightRow[]
  /** the items with no balance record: without them the shares now cannot be told */
  missing: string[]
  /** the item furthest from its target, in percentage points (now − target, 1 decimal); null when it cannot be told */
  gap: { id: string; pp: number } | null
}
const one = (n: number) => Math.round(n * 10) / 10

/**
 * The weights of the Investment items (inventory B G8). "Now" is each item's last balance record over the sum of the
 * items' last records — the only holdings the app knows (no prices, no 평가금): every item needs a record, else no
 * share is told (`missing` names the others), and a sum of 0 tells none either. "Target" is the item's ratio over the
 * ratios added up (a ratio sum under 100% sends the rest to the remainder, which is not held here); only in the ratio
 * split. The gap is the largest difference, with its sign.
 */
export function weightsNow(
  items: readonly Pick<Account, 'id' | 'ratio'>[],
  balances: Balance[],
  mode: SplitMode,
): Weights {
  const recs = items.map((a) => lastBalance(balances, a.id))
  const missing = items.filter((_, i) => !recs[i]).map((a) => a.id)
  const held = recs.reduce((s, r) => s + (r?.amount ?? 0), 0)
  const ratioSum = items.reduce((s, a) => s + (a.ratio ?? 0), 0)
  const rows = items.map((a, i) => ({
    id: a.id,
    now: !missing.length && held > 0 ? one((recs[i]!.amount / held) * 100) : null,
    target: mode === 'ratio' && ratioSum > 0 ? one(pctOf((a.ratio ?? 0) / ratioSum)) : null,
  }))
  let gap: Weights['gap'] = null
  for (const r of rows) {
    if (r.now === null || r.target === null) continue
    const pp = one(r.now - r.target)
    if (!gap || Math.abs(pp) > Math.abs(gap.pp)) gap = { id: r.id, pp }
  }
  return { rows, missing, gap }
}

// ---------- 가까운 목표 ----------
export interface GoalEvent {
  id: string
  ym: string
  kind: 'goal' | 'maturity'
  amount: number
}
/** The first goal reached or maturity in month `from` or later (earliest month; on the same month the list order). */
export function nearestEvent(list: readonly GoalEvent[], from: string): GoalEvent | null {
  let best: GoalEvent | null = null
  for (const e of list) if (e.ym >= from && (!best || e.ym < best.ym)) best = e
  return best
}

// ---------- CSV (inventory B G9) ----------
/** The column names of a Savings / Investment CSV (the page gives them in the screen language). */
export interface GroupCsvHead {
  name: string
  kind: string
  bank: string
  last4: string
  amount: string
  ratio: string
  month: string
  from: string
  stop: string
  rate: string
  term: string
  goal: string
  limit: string
  afterMaturity: string
  balance: string
  end: string
  note: string
}
export interface GroupCsvItem {
  account: Account
  /** what the item gets in the month shown */
  amount: number
  /** its last balance record (null: none) */
  balance: number | null
  /** its projected balance at the end of the month shown (null: no record) */
  end: number | null
}
/**
 * The items of a Savings / Investment month as CSV rows (a head row first): the stored fields as they are (the ratio in
 * percent), the month's amount and the balances the page shows. Empty cells for what an item does not have.
 */
export function groupCsvRows(head: GroupCsvHead, items: readonly GroupCsvItem[]): CsvCell[][] {
  const h = head
  const rows: CsvCell[][] = [
    [
      h.name,
      h.kind,
      h.bank,
      h.last4,
      h.amount,
      h.ratio,
      h.month,
      h.from,
      h.stop,
      h.rate,
      h.term,
      h.goal,
      h.limit,
      h.afterMaturity,
      h.balance,
      h.end,
      h.note,
    ],
  ]
  for (const { account: a, amount, balance, end } of items) {
    rows.push([
      a.name,
      a.kind ?? '',
      a.bank ?? '',
      a.last4 ?? '',
      a.amount ?? null,
      a.ratio === null || a.ratio === undefined ? null : pctOf(a.ratio),
      Math.round(amount),
      a.from ?? '',
      a.stopFrom ?? '',
      a.rate ?? '',
      a.term ?? '',
      a.goal ?? null,
      a.annualLimit ?? null,
      a.afterMaturity ?? '',
      balance,
      end === null ? null : Math.round(end),
      a.note ?? '',
    ])
  }
  return rows
}

export interface LivingCsvHead {
  name: string
  kind: string
  method: string
  amount: string
  month: string
  from: string
  note: string
}
/** The living items as CSV rows (a head row first): the stored fields and what each sends in the month shown. */
export function livingCsvRows(
  head: LivingCsvHead,
  items: readonly { item: LivingItem; amount: number }[],
): CsvCell[][] {
  const h = head
  const rows: CsvCell[][] = [[h.name, h.kind, h.method, h.amount, h.month, h.from, h.note]]
  for (const { item: x, amount } of items)
    rows.push([
      x.name,
      x.kind,
      x.payMethod,
      x.amount,
      Math.round(amount),
      x.from ?? '',
      x.note ?? '',
    ])
  return rows
}
