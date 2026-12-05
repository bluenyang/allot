// A made-up month of data in the shape a user's real data has (spec 020 plan 1, risk "여유 숫자가 바뀜"): a pay account,
// a subscription account, a card account, a buffer account, savings and a left-over account; subscriptions paid from an
// account, with a card, in USD, yearly and with no way of paying said; every kind of spending (a card lump sum, a card
// installment with a paid round, a split from the salary, a lump sum from the subscription account, a buffer use, a
// cancelled one with a paid round); an extra income with a receipt, a plan change, a regular transfer, an outgo card and
// balance records. No database; tests/unit/actuals.test.ts reads it, and `numbersOf` is what it compares.
import { DEFAULT_SETTINGS } from '../../../src/data/defaults'
import type {
  Account,
  AccountTransfer,
  ActualAmount,
  AllocationTarget,
  Balance,
  Card,
  IncomeItem,
  IncomeReceipt,
  LivingItem,
  OutgoCard,
  Phase,
  PlanChange,
  Settings,
  Spending,
  SpendingRound,
  Subscription,
} from '../../../src/data/types'
import type { AccountState } from '../../../src/lib/calc'

export const S: Settings = {
  ...DEFAULT_SETTINGS,
  netPay: 3_200_000,
  payDay: 25,
  transferDay: 26,
  billingDay: 14,
  fxRate: 1380,
  fxBuffer: 3,
  subRound: 10_000,
  payAccountId: 'pay',
}

const acc = (id: string, over: Partial<Account> = {}): Account => ({
  id,
  name: id,
  role: '',
  inflow: '',
  outflow: '',
  buffer: 0,
  goal: null,
  annualLimit: null,
  use: 'other',
  amount: 0,
  ratio: null,
  from: null,
  stopFrom: null,
  goalAck: null,
  amounts: {},
  ...over,
})

export const ACCOUNTS: Account[] = [
  acc('pay'),
  acc('subs'),
  acc('living'),
  acc('cardacc'),
  acc('buf', { buffer: 1_000_000 }),
  acc('trip'),
  acc('save', { use: 'saving', amount: 300_000 }),
  acc('rest'),
]
export const TARGETS: AllocationTarget[] = [
  { id: 't-living', name: 'Living', kind: 'living', accountId: 'living', amountMode: 'outgo' },
  { id: 't-subs', name: 'Subs', kind: 'subscriptions', accountId: 'subs', amountMode: 'outgo' },
  { id: 't-card', name: 'Card', kind: 'fixed', accountId: 'cardacc', amountMode: 'outgo' },
  { id: 't-trip', name: 'Trip', kind: 'fixed', accountId: 'trip', amountMode: 'amount' },
  { id: 't-save', name: 'Save', kind: 'saving', accountId: 'save', amountMode: 'amount' },
  { id: 't-rest', name: 'Rest', kind: 'remainder', accountId: 'rest', amountMode: 'remainder' },
]
export const PHASES: Phase[] = [
  { id: 'p1', label: '1', name: 'one', from: '2026-01', to: null, amounts: { 't-trip': 150_000 } },
]
export const LIVING: LivingItem[] = [
  {
    id: 'l-food',
    name: 'Food',
    kind: 'food',
    payMethod: '',
    amount: 400_000,
    from: null,
    code: 'food',
    amounts: {},
  },
  {
    id: 'l-transit',
    name: 'Transit',
    kind: 'transit',
    payMethod: '',
    amount: 90_000,
    from: null,
    code: 'transit',
    amounts: {},
  },
]
export const CARDS: Card[] = [
  { id: 'c1', name: 'Card one', last4: '', accountId: 'cardacc', billingDay: 14 },
  { id: 'c2', name: 'Card two', last4: '', accountId: 'buf', billingDay: 20 },
]
const sub = (id: string, over: Partial<Subscription>): Subscription => ({
  id,
  name: `Sub ${id}`,
  category: 'content',
  plan: 'p',
  amount: 10_000,
  currency: 'KRW',
  vat: 0,
  cycle: 'monthly',
  status: 'active',
  nextDate: '2026-11-03',
  path: 'direct',
  verified: false,
  ...over,
})
export const SUBS: Subscription[] = [
  sub('s-acc', { amount: 17_000, nextDate: '2026-11-03', accountId: 'subs' }),
  sub('s-usd', { amount: 20, currency: 'USD', vat: 10, nextDate: '2026-11-10', cardId: 'c1' }),
  sub('s-year', { amount: 120_000, cycle: 'yearly', nextDate: '2026-12-15', accountId: 'subs' }),
  sub('s-none', { amount: 9_900, nextDate: '2026-11-20' }),
  sub('s-gone', { amount: 5_000, status: 'cancelled', nextDate: '2026-11-08', accountId: 'subs' }),
]
export const PLAN_CHANGES: PlanChange[] = [
  { id: 'pc1', subId: 's-acc', effective: '2027-01-01', to: { amount: 19_000 }, note: '' },
]
const r = (
  no: number,
  date: string,
  amount: number,
  state: SpendingRound['state'] = 'left',
): SpendingRound => ({ no, date, amount, state, edited: false })
const sp = (id: string, over: Partial<Spending>): Spending => ({
  id,
  name: `Spend ${id}`,
  category: 'other',
  bought: '2026-11-05',
  amount: 0,
  currency: 'KRW',
  fxRate: null,
  fxBuffer: null,
  how: 'lump',
  payBy: 'card',
  count: 1,
  fee: 0,
  interval: null,
  cancelled: false,
  cardId: null,
  refillFrom: null,
  rounds: [],
  ...over,
})
export const SPENDINGS: Spending[] = [
  sp('sp-lump', { amount: 100_000, cardId: 'c1', rounds: [r(1, '2026-12-14', 100_000)] }),
  sp('sp-inst', {
    how: 'installment',
    amount: 600_000,
    count: 3,
    cardId: 'c1',
    bought: '2026-10-20',
    rounds: [
      r(1, '2026-11-14', 200_000, 'paid'),
      r(2, '2026-12-14', 200_000),
      r(3, '2027-01-14', 200_000),
    ],
  }),
  sp('sp-split', {
    how: 'split',
    payBy: 'salary',
    amount: 100_000,
    count: 2,
    interval: 'monthly',
    rounds: [r(1, '2026-11-20', 50_000), r(2, '2026-12-20', 50_000)],
  }),
  sp('sp-subs', {
    payBy: 'subs',
    amount: 30_000,
    bought: '2026-11-12',
    rounds: [r(1, '2026-11-12', 30_000)],
  }),
  sp('sp-buf', {
    how: 'buffer',
    amount: 300_000,
    count: 3,
    cardId: 'c2',
    bought: '2026-11-02',
    refillFrom: '2026-12-01',
    rounds: [r(1, '2026-12-01', 100_000), r(2, '2027-01-01', 100_000), r(3, '2027-02-01', 100_000)],
  }),
  sp('sp-cancel', {
    amount: 80_000,
    cardId: 'c1',
    cancelled: true,
    bought: '2026-10-02',
    rounds: [r(1, '2026-11-14', 80_000, 'paid')],
  }),
]
export const INCOMES: IncomeItem[] = [
  {
    id: 'i-side',
    name: 'Side',
    cycle: 'monthly',
    month: null,
    day: 10,
    amount: 200_000,
    accountId: 'pay',
  },
]
export const RECEIPTS: IncomeReceipt[] = [
  { id: 'rc1', itemId: null, ym: '2026-11', amount: 3_250_000, date: '2026-11-25' },
]
export const BALANCES: Balance[] = [
  { id: 'b1', accountId: 'pay', date: '2026-10-31', amount: 2_000_000 },
  { id: 'b2', accountId: 'subs', date: '2026-10-31', amount: 100_000 },
  { id: 'b3', accountId: 'cardacc', date: '2026-10-31', amount: 500_000 },
  { id: 'b4', accountId: 'buf', date: '2026-10-31', amount: 1_000_000 },
  { id: 'b5', accountId: 'rest', date: '2026-10-31', amount: 50_000 },
  { id: 'b6', accountId: 'living', date: '2026-10-31', amount: 30_000 },
]
export const TRANSFERS: AccountTransfer[] = [
  {
    id: 'x1',
    name: 'To trip',
    fromAccountId: 'rest',
    toAccountId: 'trip',
    amount: 20_000,
    day: 5,
    fromYm: '2026-11',
    stopYm: null,
    shift: 'none',
  },
]
export const OUTGO: OutgoCard[] = [
  {
    id: 'oc1',
    kind: 'regular',
    name: 'Media',
    sourceAccountId: 'subs',
    items: [{ type: 'subscription', id: 's-none' }],
  },
]

/** The state, with `over` on top (e.g. `{ actuals: [...] }`). A new object each call, so a test may change it. */
export const state = (
  over: Partial<AccountState> & { actuals?: ActualAmount[] } = {},
): AccountState => ({
  settings: { ...S },
  phases: PHASES,
  targets: TARGETS,
  living: { food: 400_000, transit: 90_000, allowance: 0 },
  livingItems: LIVING,
  monthAdjusts: [],
  subscriptions: SUBS,
  planChanges: PLAN_CHANGES,
  spendings: SPENDINGS,
  cards: CARDS,
  accounts: ACCOUNTS,
  balances: BALANCES,
  transfers: TRANSFERS,
  incomes: INCOMES,
  incomeReceipts: RECEIPTS,
  incomeExtras: [],
  outgoCards: OUTGO,
  ...over,
})

export const MONTHS = ['2026-10', '2026-11', '2026-12', '2027-01', '2027-02']

/** The calc functions `numbersOf` reads: the module under test (or an older copy of it, to compare). */
export interface CalcLike {
  monthMoney: (
    st: never,
    ym: string,
  ) => {
    transfer: { transfer: number; needed: number }
    dist: { rows: { key: string; amount: number }[]; remainder: number }
    spend: { subs: number; remainder: number; general: number; installment: number }
    income: { total: number }
  }
  flowAt: (
    st: never,
    ym: string,
  ) => {
    totals: Record<string, number>
    map: { cards: { id: string; amount: number }[] }
    plan: {
      cards: { cardId: string; subs: number; spend: number; refill: number }[]
      subs: { accountId: string | null; amount: number }[]
    }
  }
  projectAccount: (
    acc: Account,
    st: never,
    off: ReadonlySet<string>,
    from: string,
    months?: number,
  ) => { ym: string; inflow: number; outflow: number; end: number }[] | null
  leftoverAfterTransfer: (
    st: never,
    ym: string,
    off?: ReadonlySet<string>,
    spendings?: Spending[],
  ) => { transfer: number; paid: number; left: number }
  outgoOf: (
    st: never,
    ctx: never,
  ) => { spending: { id: string }; round: { no: number }; amount: number; ym: string }[]
  ctxOf: (st: never) => never
}

/**
 * Every number the screens and the tools show for the fixture's months, as plain JSON: each month's transfer, the
 * distribution, the left over, the spendings, the income; the money flow's totals, cards and plan; every account's
 * projected balance; the subscription account's left after the transfer; every round's counted amount.
 */
export function numbersOf(calc: CalcLike, st: AccountState) {
  const none: ReadonlySet<string> = new Set()
  const s = st as never
  return {
    months: MONTHS.map((ym) => {
      const m = calc.monthMoney(s, ym)
      const f = calc.flowAt(s, ym)
      return {
        ym,
        transfer: m.transfer.transfer,
        needed: m.transfer.needed,
        rows: m.dist.rows.map((x) => [x.key, Math.round(x.amount)]),
        remainder: Math.round(m.dist.remainder),
        spend: [m.spend.subs, m.spend.remainder, m.spend.general, m.spend.installment],
        income: m.income.total,
        totals: f.totals,
        map: f.map.cards.map((c) => [c.id, Math.round(c.amount)]),
        bills: f.plan.cards.map((b) => [b.cardId, b.subs, b.spend, b.refill]),
        direct: f.plan.subs.map((x) => [x.accountId, x.amount]),
        leftover: calc.leftoverAfterTransfer(s, ym, none, st.spendings),
      }
    }),
    balances: st.accounts.map((a) => [
      a.id,
      calc
        .projectAccount(a, s, none, '2026-11', 4)
        ?.map((p) => [p.ym, p.inflow, p.outflow, p.end]) ?? null,
    ]),
    rounds: calc.outgoOf(s, calc.ctxOf(s)).map((o) => [o.spending.id, o.round.no, o.amount, o.ym]),
  }
}
