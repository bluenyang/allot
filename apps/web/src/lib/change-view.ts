// How a change reads in a line (spec 022 R-4, 대기 중인 변경 and 변경 내역 in the design's layout): the area a table belongs
// to (the design's chips 분배 · 수입 · 지출 · 저축 · 설정, with 일정 for the schedule's tables), the one before → after pair
// a change shows in its line when it has one, when a proposal applies, what it does to 여유, and the search over what
// is loaded. Pure; the screens word the values (src/lib/proposals.ts `worded`, `fieldName`).

export type AreaId = 'flow' | 'income' | 'spend' | 'saving' | 'events' | 'settings' | 'other'
/** The chips, in the design's order; `other` (a table this list does not know) is listed only under 전체. */
export const AREA_IDS: readonly Exclude<AreaId, 'other'>[] = [
  'flow',
  'income',
  'spend',
  'saving',
  'events',
  'settings',
]

const AREA_OF: Record<string, AreaId> = {
  allocation_target: 'flow',
  phase: 'flow',
  phase_amount: 'flow',
  remainder_split: 'flow',
  month_adjust: 'flow',
  account_transfer: 'flow',
  outgo_card: 'flow',
  outgo_card_item: 'flow',
  income_item: 'income',
  income_receipt: 'income',
  income_extra: 'income',
  subscription: 'spend',
  plan_change: 'spend',
  spending: 'spend',
  spending_round: 'spend',
  card: 'spend',
  actual_amount: 'spend',
  living: 'spend',
  living_item: 'spend',
  living_phase_amount: 'spend',
  bank_account: 'saving',
  account_balance: 'saving',
  account_phase_amount: 'saving',
  debt: 'saving',
  plan_event: 'events',
  check_item: 'events',
  schedule_item: 'events',
  settings: 'settings',
  preference: 'settings',
  holiday_set: 'settings',
  foreign_currency: 'settings',
}

export const areaOfTable = (table: string): AreaId => AREA_OF[table] ?? 'other'

/** The areas a set of changes touches, each once, in the order of the changes. */
export function areasOf(tables: readonly string[]): AreaId[] {
  const out: AreaId[] = []
  for (const t of tables) {
    const a = areaOfTable(t)
    if (!out.includes(a)) out.push(a)
  }
  return out
}

/** Whether a set of changes is shown under an area chip: any of its changes is in that area ('all': every set). */
export const inArea = (tables: readonly string[], area: AreaId | 'all') =>
  area === 'all' || areasOf(tables).includes(area)

export interface ChangeLike {
  op: 'insert' | 'update' | 'delete'
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
}

/**
 * What a line shows in its 바뀐 것 place:
 * - `pair`: one row updated in one field — that field before → after;
 * - `insert` / `delete`: one row added or removed — with its amount when it has one (the first money field);
 * - `fields`: one row updated in several fields (n of them; the full list is in the detail);
 * - `rows`: several rows (n);
 * null when there is no change at all.
 */
export type ChangePair =
  | { kind: 'pair'; field: string; b: unknown; a: unknown }
  | { kind: 'insert'; field?: string; a?: unknown }
  | { kind: 'delete'; field?: string; b?: unknown }
  | { kind: 'fields'; n: number }
  | { kind: 'rows'; n: number }

/** The fields an added or removed row is told by, in this order. */
export const AMOUNT_FIELDS = [
  'amount',
  'goal',
  'deposit',
  'netPay',
  'annualLimit',
  'buffer',
] as const
const same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y)

export function changedFields(c: ChangeLike, hidden: ReadonlySet<string>): string[] {
  const keys = new Set(
    [...Object.keys(c.before ?? {}), ...Object.keys(c.after ?? {})].filter((k) => !hidden.has(k)),
  )
  return [...keys].filter((k) => c.op !== 'update' || !same(c.before?.[k], c.after?.[k]))
}

export function changePair(
  changes: readonly ChangeLike[],
  hidden: ReadonlySet<string>,
): ChangePair | null {
  if (!changes.length) return null
  if (changes.length > 1) return { kind: 'rows', n: changes.length }
  const c = changes[0]!
  if (c.op === 'update') {
    const f = changedFields(c, hidden)
    if (f.length === 1)
      return { kind: 'pair', field: f[0]!, b: c.before?.[f[0]!], a: c.after?.[f[0]!] }
    return { kind: 'fields', n: f.length }
  }
  const row = (c.op === 'insert' ? c.after : c.before) ?? {}
  const field = AMOUNT_FIELDS.find((k) => typeof row[k] === 'number')
  if (c.op === 'insert')
    return field ? { kind: 'insert', field, a: row[field] } : { kind: 'insert' }
  return field ? { kind: 'delete', field, b: row[field] } : { kind: 'delete' }
}

const YM = /^\d{4}-\d{2}$/
const YMD = /^\d{4}-\d{2}-\d{2}$/
/**
 * When a proposal's rows say they apply: from a date (`effective` of a plan change), from a month (`fromYm`, a phase's
 * `from`), or in one month only (`ym`: a month adjustment, money received, an actual amount). Null when the rows carry
 * no such field: the change applies when it is confirmed.
 */
export function applyWhen(
  rows: readonly (ChangeLike & { table: string })[],
): { kind: 'from' | 'month'; at: string } | null {
  for (const c of rows) {
    const r = (c.op === 'delete' ? c.before : c.after) ?? {}
    if (typeof r.effective === 'string' && YMD.test(r.effective))
      return { kind: 'from', at: r.effective }
    if (typeof r.fromYm === 'string' && YM.test(r.fromYm)) return { kind: 'from', at: r.fromYm }
    if (c.table === 'phase' && typeof r.from === 'string' && YM.test(r.from))
      return { kind: 'from', at: r.from }
    if (typeof r.ym === 'string' && YM.test(r.ym)) return { kind: 'month', at: r.ym }
  }
  return null
}

/** The first previewed month whose 여유 moves, and by how much (after − before); null when none moves. */
export function remainderEffect(
  months: readonly { month: string; remainderKrw: { before: number; after: number } }[],
): { month: string; d: number } | null {
  for (const m of months) {
    const d = m.remainderKrw.after - m.remainderKrw.before
    if (d !== 0) return { month: m.month, d }
  }
  return null
}

/**
 * Whether the words of a line match a search: the text as typed (any case), or, when it holds digits, the digits with
 * the money signs, commas and spaces taken out of both ("50000" finds "₩50,000").
 */
export function matchesQuery(texts: readonly string[], q: string): boolean {
  const query = q.trim().toLowerCase()
  if (!query) return true
  const hay = texts.join('\n').toLowerCase()
  if (hay.includes(query)) return true
  const strip = (s: string) => s.replace(/[₩$€¥£,\s]/g, '')
  const qd = strip(query)
  return /\d/.test(qd) && strip(hay).includes(qd)
}
