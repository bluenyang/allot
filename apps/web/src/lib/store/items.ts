import { api } from '../api'
import type { Scope } from '../session-guard'
import { loadState, save } from './save'
import { type State, store } from './state'

export const RESOURCES = {
  subscriptions: '/api/subscriptions',
  planChanges: '/api/plan-changes',
  phases: '/api/phases',
  events: '/api/events',
  checks: '/api/checks',
  accounts: '/api/accounts',
  debts: '/api/debts',
  remainderSplit: '/api/remainder-split',
  targets: '/api/targets',
  holidaySets: '/api/holiday-sets',
  spendings: '/api/spendings',
  livingItems: '/api/living-items',
  balances: '/api/balances',
  cards: '/api/cards',
  monthAdjusts: '/api/month-adjusts',
  currencies: '/api/currencies',
  schedules: '/api/schedules',
  incomes: '/api/incomes',
  incomeReceipts: '/api/income-receipts',
  incomeExtras: '/api/income-extras',
  transfers: '/api/transfers',
  outgoCards: '/api/outgo-cards',
  actuals: '/api/actuals',
} as const

/** Lists whose delete also changes other rows on the server (unlinks, spec 013 S-9, S-13): reload the state after one. */
const RELOAD_AFTER_DELETE: ReadonlySet<ListKey> = new Set<ListKey>([
  'accounts',
  'cards',
  'livingItems',
  'phases',
  'subscriptions',
  'spendings',
  'incomes',
]) // spec 019 S-35: and the outgo cards that hold the row // a phase takes its item amounts (review 1 F-6)
export type ListKey = keyof typeof RESOURCES

/** Create (no id) or replace an item; returns the saved item. */
export function saveItem<K extends ListKey>(
  key: K,
  item: State[K][number],
): Promise<State[K][number]> {
  return save((s) => putItem(s, key, item))
}

/** saveItem's request and store update, inside a caller's session scope. */
export async function putItem<K extends ListKey>(
  s: Scope,
  key: K,
  item: State[K][number],
): Promise<State[K][number]> {
  const { id, ...body } = item as { id: string }
  const saved = await api<{ id: string }>(
    id ? 'PUT' : 'POST',
    id ? `${RESOURCES[key]}/${id}` : RESOURCES[key],
    body,
  )
  s.ifCurrent(() => {
    // the list is read now, after the answer: the store may have been loaded again meanwhile
    const list = store[key] as { id: string }[]
    const i = list.findIndex((x) => x.id === saved.id)
    if (i >= 0) list[i] = saved
    else list.push(saved)
    // spec 020 D-1: an actual amount moved onto another one's key is saved over that one, and its own row goes
    if (key === 'actuals' && id && saved.id !== id) {
      const j = list.findIndex((x) => x.id === id)
      if (j >= 0) list.splice(j, 1)
    }
    // Mirrors the server: a target whose kind takes no phase amounts loses them (spec 013 S-3) — only the remainder
    // target since W-18 (spec 019 S-25: a living or subscriptions target may be 고정; server/validation.ts AMOUNT_KINDS)
    if (key === 'targets' && (saved as { kind?: string }).kind === 'remainder') {
      for (const p of store.phases) delete p.amounts[saved.id]
    }
  })
  return saved as State[K][number]
}

export function deleteItem(key: ListKey, id: string) {
  return save(async (s) => {
    await api('DELETE', `${RESOURCES[key]}/${id}`)
    s.ifCurrent(() => {
      const list = store[key] as { id: string }[]
      const i = list.findIndex((x) => x.id === id)
      if (i >= 0) list.splice(i, 1) // never splice(-1): a missing id removes nothing
      // Cascades in the DB, mirrored here: a subscription takes its plan changes, a target its phase amounts.
      if (key === 'subscriptions')
        store.planChanges = store.planChanges.filter((c) => c.subId !== id)
      if (key === 'targets') for (const p of store.phases) delete p.amounts[id]
      if (key === 'accounts') {
        store.balances = store.balances.filter((b) => b.accountId !== id)
        store.transfers = store.transfers.filter(
          (x) => x.fromAccountId !== id && x.toAccountId !== id,
        ) // spec 019 S-9
      }
      if (key === 'incomes')
        store.incomeReceipts = store.incomeReceipts.filter((r) => r.itemId !== id)
    })
    if (RELOAD_AFTER_DELETE.has(key)) await loadState()
  })
}

/** One operation of `saveBatch`: a list (by its store key), what to do, the row's id and its body. */
export interface BatchOp {
  key: 'targets' | 'transfers' | 'phases'
  action: 'create' | 'update' | 'delete'
  id?: string
  data?: unknown
}
const BATCH_PATHS = { targets: 'targets', transfers: 'transfers', phases: 'phases' } as const

/**
 * Several changes as one change set (spec 019 S-15, S-16, `POST /api/batch`): one revert takes them all back. `$new:<n>`
 * in an id, a `…Id` field or a key of `amounts` names the row operation n creates. The state is read again after it,
 * so the store holds what the server has (the rows of a batch touch more than one list).
 */
export function saveBatch(ops: BatchOp[]) {
  return save(async () => {
    const res = await api<{ rows: unknown[] }>('POST', '/api/batch', {
      ops: ops.map(({ key, ...o }) => ({ resource: BATCH_PATHS[key], ...o })),
    })
    await loadState()
    return res.rows
  })
}
