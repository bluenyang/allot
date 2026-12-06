// How a changed row reads: table, row and field names, and a stored value as words.
import { lang, t, te, type MessageKey } from '../../i18n'
import { fxAmount } from '../currency'
import { fmtDate, fmtMoney } from '../display'
import { catLabel, cycleLabel, pathLabel, statusLabel } from '../labels'
import { store, subName } from '../store'
import type { Proposal, RowChange } from './types'

// ── What a row is ──
/**
 * The income a money-received row is for (spec 014 S-3): null is the salary; an income that is gone (its receipts went
 * with it, so the change set shows both) reads as "정기 수입", never its id (review 2 F-5).
 */
export const incomeOf = (id: unknown) =>
  id === null || id === undefined
    ? t('income.salary' as MessageKey)
    : (store.incomes.find((x) => x.id === id)?.name ?? t('history.table.income_item' as MessageKey))
/** A table's name; the rc.3 tables (spec 013 S-22, S-23) keep theirs in the currency messages. */
export const tableName = (name: string) => {
  for (const k of [`history.table.${name}`, `currency.tables.${name}`])
    if (te(k)) return t(k as MessageKey)
  return name
}
const HIDDEN = new Set(['userId', 'seq', 'id'])
const targetName = (id: string) => store.targets.find((x) => x.id === id)?.name ?? id
const phaseName = (id: string) => {
  const p = store.phases.find((x) => x.id === id)
  return p ? `${p.label} ${p.name}` : id
}
/**
 * A card or an account by its name: what a row's `cardId` (a subscription's or a spending's card), `accountId` (the
 * account of a card, a target, a subscription, …) and the settings' `monthBasisCardId` read as (spec 018 S-8). One that
 * is gone reads as its id, as a target does.
 */
export const cardLabel = (id: string) => store.cards.find((x) => x.id === id)?.name ?? id
export const accountLabel = (id: string) => store.accounts.find((x) => x.id === id)?.name ?? id
export const rowLabel = (c: RowChange) => {
  const r = c.after ?? c.before ?? {}
  if (c.table === 'plan_change' && typeof r.subId === 'string') return subName(r.subId)
  if (c.table === 'phase_amount')
    return `${phaseName(String(r.phaseId))} · ${targetName(String(r.targetId))}`
  // a month adjustment: its target and month (spec 013 S-14, review rc2-1 F-3)
  if (c.table === 'month_adjust')
    return `${targetName(String(r.targetId))} · ${monthLabel(String(r.ym))}`
  // money received (spec 014 S-3): the income it is for (null = the salary) and its month (review 1 F-1)
  if (c.table === 'income_receipt') {
    return `${incomeOf(r.itemId)} · ${monthLabel(String(r.ym))}`
  }
  // an actual amount (spec 020 D-1): what it is for — a subscription and its month, a spending (and its round)
  if (c.table === 'actual_amount') {
    const sp =
      typeof r.spendingId === 'string'
        ? (store.spendings.find((x) => x.id === r.spendingId)?.name ?? t('history.table.spending'))
        : ''
    if (r.subject === 'sub' && typeof r.subId === 'string')
      return `${subName(r.subId)} · ${monthLabel(String(r.ym))}`
    if (r.subject === 'round') return `${sp} · ${t('actual.round', { n: Number(r.roundNo) })}`
    return sp
  }
  const name = r.name ?? r.text ?? r.title ?? r.label
  return typeof name === 'string' && name ? name : ''
}
/** "Subscription · Name" without the operation; the operation is a pill beside it. */
export const rowTarget = (c: RowChange) =>
  `${tableName(c.table)}${rowLabel(c) ? ` · ${rowLabel(c)}` : ''}`
export const rowTitle = (c: RowChange) =>
  `${tableName(c.table)} ${t(`history.op.${c.op}`)}${rowLabel(c) ? ` · ${rowLabel(c)}` : ''}`
// The order a subscription's fields read in (the canvas); the others keep the order they came in.
const ORDER = [
  'category',
  'plan',
  'status',
  'currency',
  'amount',
  'vat',
  'cycle',
  'nextDate',
  'path',
  'verified',
  'note',
]
const rank = (k: string) => {
  const i = ORDER.indexOf(k)
  return i < 0 ? -1 : i
}
export const rowFields = (c: RowChange) => {
  const r = c.after ?? c.before ?? {}
  // an added or removed row already has its name in the heading
  const skipName = c.op !== 'update' && typeof r.name === 'string' && rowLabel(c) === r.name
  const keys = new Set(
    [...Object.keys(c.before ?? {}), ...Object.keys(c.after ?? {})].filter(
      (k) => !HIDDEN.has(k) && !(skipName && k === 'name'),
    ),
  )
  const all = [...keys]
  return [
    ...all.filter((k) => rank(k) >= 0).sort((a, b) => rank(a) - rank(b)),
    ...all.filter((k) => rank(k) < 0),
  ]
    .map((k) => ({ k, b: c.before?.[k], a: c.after?.[k] }))
    .filter((f) => c.op !== 'update' || JSON.stringify(f.b) !== JSON.stringify(f.a))
}
/** Fields whose name differs in one table: a currency's `rate` is its exchange rate, an account's its interest rate. */
const TABLE_FIELDS: Record<string, readonly string[]> = { foreign_currency: ['rate'] }
/** A field's name (`table`, when known, picks a table's own name for it); the rc.3 fields are in the currency messages. */
export const fieldName = (k: string, table?: string) => {
  if (table && TABLE_FIELDS[table]?.includes(k)) return t(`currency.fields.${k}` as MessageKey)
  for (const key of [`pending.fields.${k}`, `currency.fields.${k}`])
    if (te(key)) return t(key as MessageKey)
  return k
}

/** Fields whose value reads differently in one table: a currency's `buffer` is a percent, an account's an amount (review rc3-1 F-5). */
const TABLE_PERCENT: Record<string, readonly string[]> = { foreign_currency: ['buffer'] }
/**
 * A stored value as words: "월간", "₩9,900", "0%", "미확인", a date in the user's format; a code or text as it is.
 * `table`, when known, picks a table's own reading of the field (as `fieldName` does).
 */
export function worded(
  field: string,
  v: unknown,
  row?: Record<string, unknown> | null,
  table?: string,
): string {
  if (table === 'income_receipt' && field === 'itemId') return incomeOf(v)
  if (v === null || v === undefined || v === '') return '—'
  const word = (f: () => string) => {
    try {
      return f()
    } catch {
      return String(v)
    }
  }
  if (table && TABLE_PERCENT[table]?.includes(field)) return `${String(v)}%`
  switch (field) {
    case 'category':
      return word(() => catLabel(String(v)))
    case 'status':
      return te(`label.status.${String(v)}`) ? statusLabel(String(v)) : String(v)
    case 'cycle':
      return word(() => cycleLabel(String(v)))
    case 'path':
      return word(() => pathLabel(String(v)))
    case 'amount':
      return typeof v === 'number'
        ? typeof row?.currency === 'string' && row.currency !== 'KRW'
          ? fxAmount(row.currency, v)
          : fmtMoney(v)
        : String(v)
    // spec 013 money fields (review 2 F-8)
    case 'deposit':
    case 'buffer':
    case 'goal':
    case 'annualLimit':
    case 'goalAck':
      return typeof v === 'number' ? fmtMoney(v) : String(v)
    case 'vat':
      return `${String(v)}%`
    case 'targetId':
      return targetName(String(v))
    case 'cardId':
    case 'monthBasisCardId':
      return cardLabel(String(v))
    case 'accountId':
    case 'fromAccountId':
    case 'toAccountId':
      return accountLabel(String(v))
    case 'amountMode':
      return v === 'amount' || v === 'outgo' || v === 'remainder' ? t(`flow.mode.${v}`) : String(v)
    case 'fromYm':
    case 'stopYm':
      return typeof v === 'string' && /^\d{4}-\d{2}$/.test(v) ? monthLabel(v) : String(v)
    case 'ym':
      return typeof v === 'string' && /^\d{4}-\d{2}$/.test(v) ? monthLabel(v) : String(v)
    case 'verified':
      return v ? t('pending.verifiedYes') : t('pending.verifiedNo')
    // what an actual amount is for (spec 020 D-1): the table its key points at
    case 'subject':
      return table === 'actual_amount'
        ? tableName(v === 'sub' ? 'subscription' : v === 'round' ? 'spending_round' : 'spending')
        : String(v)
    // who wrote an actual amount or a receipt down (spec 020 D-1, D-2)
    case 'source':
      return (table === 'actual_amount' || table === 'income_receipt') &&
        te(`actual.src.${String(v)}`)
        ? t(`actual.src.${String(v)}` as MessageKey)
        : String(v)
    case 'sendsCardBills':
    case 'sendsTransfers':
      return v ? t('flow.along.yes') : t('flow.along.no')
    case 'done':
      return v ? t('pending.doneYes') : t('pending.doneNo')
    case 'nextDate':
    case 'effective':
      return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? fmtDate(v) : String(v)
    default:
      return typeof v === 'object' ? JSON.stringify(v) : String(v)
  }
}
export const summary = (p: Proposal) => {
  const first = p.preview.rows[0]
  if (!first) return t('history.noChange')
  const head = rowTitle(first)
  return p.preview.rows.length > 1
    ? t('history.andMore', { head, n: p.preview.rows.length - 1 })
    : head
}
export const money = (n: number | null) => (n === null ? '—' : fmtMoney(n))
export const changed = (d: { before: number | null; after: number | null }) => d.before !== d.after
export const monthLabel = (ym: string) => ym.replace('-', '. ')
const loc = () => (lang.value === 'en' ? 'en-US' : 'ko-KR')
export const when = (at: string) => {
  const d = new Date(at)
  return `${fmtDate(d)} ${d.toLocaleTimeString(loc(), { timeStyle: 'short' })}`
}
