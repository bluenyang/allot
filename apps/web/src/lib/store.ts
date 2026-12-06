import { needsHolidays, priced } from '@allot/core/calc'
import { DEFAULT_LIVING, DEFAULT_PREFERENCES, DEFAULT_SETTINGS } from '@allot/core/data/defaults'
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
  OutgoCard,
  Phase,
  PlanChange,
  PlanEvent,
  Preferences,
  Priced,
  RemainderSplit,
  ScheduleItem,
  Settings,
  MonthAdjust,
  Spending,
  Subscription,
} from '@allot/core/data/types'
import { computed, markRaw, reactive } from 'vue'

import { t } from '../i18n'
import { ApiError, api } from './api'
import { offDays } from './holidays-lazy'
import { createSessionGuard, type Scope } from './session-guard'

// App state comes from the API (PostgreSQL). Every change goes to the API first;
// the store is updated from the server's answer, so what you see is what is saved.
export interface State {
  settings: Settings
  /** The old living row, from the three coded living items (spec 013 S-2). */
  living: Living
  livingItems: LivingItem[]
  balances: Balance[]
  cards: Card[]
  monthAdjusts: MonthAdjust[]
  /** Foreign currencies other than USD (spec 013 S-23) and the user's own monthly dates (S-22). */
  currencies: ForeignCurrency[]
  schedules: ScheduleItem[]
  targets: AllocationTarget[]
  subscriptions: Subscription[]
  planChanges: PlanChange[]
  phases: Phase[]
  events: PlanEvent[]
  checks: CheckItem[]
  accounts: Account[]
  debts: Debt[]
  remainderSplit: RemainderSplit[]
  preferences: Preferences
  holidaySets: HolidaySet[]
  spendings: Spending[]
  /** Regular incomes, money received for them, and money that came in once (spec 014 S-2–S-4). */
  incomes: IncomeItem[]
  incomeReceipts: IncomeReceipt[]
  incomeExtras: IncomeExtra[]
  /** Regular transfers between two accounts (spec 019 S-8). */
  transfers: AccountTransfer[]
  /** The outgo cards of the money flow, each with its items (spec 019 S-35). */
  outgoCards: OutgoCard[]
  /** What was really paid, in place of the expected amounts (spec 020 D-1). */
  actuals: ActualAmount[]
  /** Proposals from an AI key that wait for the user (the sidebar badge; spec 009). */
  pendingProposals: number
  /**
   * Not from the API: the holiday dates the month basis reads (spec 018 S-3; calc `ctxOf` takes a state's `off`). The
   * store works them out from the settings and the holiday sets, so every screen that hands the store to a sum counts a
   * month by the same dates.
   */
  readonly off?: ReadonlySet<string>
}

const empty = (): State => ({
  settings: { ...DEFAULT_SETTINGS },
  living: { ...DEFAULT_LIVING },
  preferences: { ...DEFAULT_PREFERENCES },
  targets: [],
  subscriptions: [],
  planChanges: [],
  phases: [],
  events: [],
  checks: [],
  accounts: [],
  debts: [],
  remainderSplit: [],
  holidaySets: [],
  spendings: [],
  livingItems: [],
  balances: [],
  cards: [],
  monthAdjusts: [],
  currencies: [],
  schedules: [],
  incomes: [],
  incomeReceipts: [],
  incomeExtras: [],
  transfers: [],
  outgoCards: [],
  actuals: [],
  pendingProposals: 0,
})

// Every holiday of the sets that are on, for as long as the holiday code computes them (src/lib/holidays.ts: 1990 to
// October 2060). Empty while no rule moves one of the three dates — the holiday code is not loaded then (spec 007 V-1) —
// and until that code is here; the value is not made reactive (it is only read).
const NO_OFF: ReadonlySet<string> = markRaw(new Set<string>())
const monthOff = computed<ReadonlySet<string>>(() => {
  if (!needsHolidays(store.settings)) return NO_OFF
  const days = offDays(store.holidaySets, '1990-01-01', '2060-10-30')
  return days ? markRaw(days) : NO_OFF
})

export const store: State = reactive<State>({
  ...empty(),
  get off() {
    return monthOff.value
  },
})
export const status = reactive({ loaded: false, loading: false, error: '' })

// The state belongs to the signed-in session. `newSession` (called when the session changes) kills every
// load and save that started before it (src/lib/session-guard.ts): a stale answer, error or recovery
// reload never reaches the next account's store. Every write after an await goes through a scope.
const guard = createSessionGuard()
export const newSession = () => guard.next()
/** The current session, noted when a screen's save starts: a save that runs several requests checks it before each one (spec 010 A-20). */
export const sessionScope = (): Scope => guard.begin()

export async function loadState() {
  const s = guard.begin()
  s.ifCurrent(() => {
    status.loading = true
  })
  try {
    const next = await api<State>('GET', '/api/state')
    s.ifCurrent(() => {
      Object.assign(store, next)
      status.loaded = true
      status.error = ''
    })
  } catch (e) {
    s.ifCurrent(() => {
      status.error = message(e)
    })
  } finally {
    s.ifCurrent(() => {
      status.loading = false
    })
  }
}

const message = (e: unknown) => (e instanceof ApiError ? e.message : t('api.offline'))

/** Run a save; on failure show the error and reload, so the screen never shows unsaved values. The writes go through `s`. */
async function save<T>(run: (s: Scope) => Promise<T>): Promise<T> {
  const s = guard.begin()
  try {
    const r = await run(s)
    s.ifCurrent(() => {
      status.error = ''
    })
    return r
  } catch (e) {
    if (s.alive()) {
      const msg = message(e)
      await loadState() // put the saved values back on screen…
      s.ifCurrent(() => {
        status.error = msg
      }) // …and keep saying why the change did not stick
    }
    throw e
  }
}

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
async function putItem<K extends ListKey>(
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

/**
 * Does a settings save need the server's USD rate first? While the daily refresh may write `fxRate` (fxAuto on, spec 013
 * S-23), a save that leaves the rate as this tab last saw it must not put back an older rate (review rc3-1 F-7).
 */
export const needsServerRate = (local: Settings, patch: Partial<Settings>): boolean =>
  (local.fxAuto || patch.fxAuto === true) &&
  (patch.fxRate === undefined || patch.fxRate === local.fxRate)

export function saveSettings(patch: Partial<Settings> = {}) {
  return save(async (s) => {
    const body = { ...store.settings, ...patch }
    // the rate the server holds now (it may have refreshed since this tab loaded); the user's own rate goes as typed
    if (needsServerRate(store.settings, patch))
      body.fxRate = (await api<State>('GET', '/api/state')).settings.fxRate
    if (!s.alive()) return
    const saved = await api<Settings>('PUT', '/api/settings', body)
    s.ifCurrent(() => {
      store.settings = saved
    })
    // spec 019 S-30: the server unlinked the targets that pointed at the new pay account; read them as it has them
    if (saved.payAccountId && store.targets.some((x) => x.accountId === saved.payAccountId))
      await loadState()
  })
}

/**
 * Save a listed currency (spec 013 S-23). While its 자동 is on and the user left the rate as this tab had it, send the rate
 * the server holds now: the daily refresh may have changed it since the tab loaded (review rc3-2 N-2, like the USD rate in
 * saveSettings). A rate the user typed goes as typed; the server still takes any rate.
 */
export function saveCurrency(
  row: ForeignCurrency,
  tabRate: number | null,
): Promise<ForeignCurrency | undefined> {
  // one session scope for the read and the save, like saveSettings (review rc3-3 N-4): a sign-out between them sends nothing
  return save(async (s) => {
    let body = row
    // auto on now or before this save (turning it off without touching the rate keeps the refreshed one, review rc3-3 N-3)
    const wasAuto = !!store.currencies.find((c) => c.id === row.id)?.auto
    if (row.id && (row.auto || wasAuto) && tabRate !== null && row.rate === tabRate) {
      const now = (await api<State>('GET', '/api/state')).currencies.find((c) => c.id === row.id)
      if (!s.alive()) return undefined
      if (now) body = { ...row, rate: now.rate }
    }
    return putItem(s, 'currencies', body)
  })
}

export function savePreferences(next: Preferences) {
  return save(async (s) => {
    const saved = await api<Preferences>('PUT', '/api/preferences', next)
    s.ifCurrent(() => {
      store.preferences = saved
    })
  })
}

export function saveLiving(patch: Partial<Living> = {}) {
  return save(async (s) => {
    const saved = await api<Living>('PUT', '/api/living', { ...store.living, ...patch })
    s.ifCurrent(() => {
      store.living = saved
    })
    await loadState() // the three values are living items now (spec 013 S-2)
  })
}

// Names the subscription page already uses.
export const upsertSub = (s: Subscription) => saveItem('subscriptions', s)
export const removeSub = (id: string) => deleteItem('subscriptions', id)
export const upsertChange = (c: PlanChange) => saveItem('planChanges', c)
export const removeChange = (id: string) => deleteItem('planChanges', id)
export const upsertSpending = (s: Spending) => saveItem('spendings', s)
export const removeSpending = (id: string) => deleteItem('spendings', id)

/** The settings with the foreign currencies: what the subscription sums take (spec 013 S-23). */
export const pricedSettings = (): Priced => priced(store.settings, store.currencies)

/** Everything the app holds, for the JSON view in the 개발 tab. */
export function exportJson(): string {
  const {
    settings,
    living,
    livingItems,
    targets,
    subscriptions,
    planChanges,
    phases,
    events,
    checks,
    accounts,
    balances,
    cards,
    monthAdjusts,
    currencies,
    schedules,
    debts,
    remainderSplit,
    preferences,
    holidaySets,
    spendings,
    incomes,
    incomeReceipts,
    incomeExtras,
    transfers,
    outgoCards,
    actuals,
  } = store
  return JSON.stringify(
    {
      settings,
      living,
      livingItems,
      targets,
      subscriptions,
      planChanges,
      phases,
      events,
      checks,
      accounts,
      balances,
      cards,
      monthAdjusts,
      currencies,
      schedules,
      debts,
      remainderSplit,
      preferences,
      holidaySets,
      spendings,
      incomes,
      incomeReceipts,
      incomeExtras,
      transfers,
      outgoCards,
      actuals,
    },
    null,
    2,
  )
}

export const subName = (id: string) => store.subscriptions.find((s) => s.id === id)?.name ?? id
