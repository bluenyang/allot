import { priced } from '@allot/core/calc'
import type {
  ForeignCurrency,
  Living,
  PlanChange,
  Preferences,
  Priced,
  Settings,
  Spending,
  Subscription,
} from '@allot/core/data/types'

import { api } from '../api'
import { deleteItem, putItem, saveItem } from './items'
import { loadState, save } from './save'
import { type State, store } from './state'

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
