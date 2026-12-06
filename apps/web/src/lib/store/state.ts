import { needsHolidays } from '@allot/core/calc'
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
  RemainderSplit,
  ScheduleItem,
  Settings,
  MonthAdjust,
  Spending,
  Subscription,
} from '@allot/core/data/types'
import { computed, markRaw, reactive } from 'vue'

import { offDays } from '../holidays-lazy'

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
