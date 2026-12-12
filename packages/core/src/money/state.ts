import type {
  Account,
  AccountTransfer,
  ActualAmount,
  AllocationTarget,
  Balance,
  Card,
  ForeignCurrency,
  IncomeExtra,
  IncomeItem,
  IncomeReceipt,
  Living,
  LivingItem,
  MonthAdjust,
  OutgoCard,
  Phase,
  PlanChange,
  Settings,
  Spending,
  Subscription,
} from '../data/types.ts'

/** What `projectAccount` and the goal and limit checks read. */
export interface AccountState extends MonthState {
  accounts: Account[]
  balances: Balance[]
  cards: Card[]
}

/**
 * One dated movement of an account (S-6). `through` marks the money that comes in for the card bills the account pays
 * (spec 018 S-6): it only passes through — it leaves again with the bills — so it is no money put into the account
 * (`yearContribution`, review 3 F-4).
 */
export interface Move {
  date: string
  amount: number
  through?: true
  /** spec 027 D-2: a card bill leaving the account — the card's id (its rounds, its subscriptions' charges, a buffer use) */
  bill?: string
}

/**
 * What `monthMoney` reads. `spendings` may be missing (none). With `livingItems` the living sum is theirs
 * (spec 013 S-2), else the old `living` row's; `accounts` are the Savings / Investment items and the
 * accounts whose stop ends a fixed target (S-3, S-7).
 */
export interface MonthState {
  settings: Settings
  phases: Phase[]
  targets: AllocationTarget[]
  living: Living
  livingItems?: LivingItem[]
  accounts?: Account[]
  /** one month's amounts of targets (spec 013 S-14) */
  monthAdjusts?: MonthAdjust[]
  subscriptions: Subscription[]
  planChanges: PlanChange[]
  spendings?: Spending[]
  /** foreign currencies other than USD (spec 013 S-23); none = USD and KRW only */
  currencies?: ForeignCurrency[]
  /** regular incomes, money received for them, money that came in once (spec 014 S-2–S-4) */
  incomes?: IncomeItem[]
  incomeReceipts?: IncomeReceipt[]
  incomeExtras?: IncomeExtra[]
  /** regular transfers between two accounts (spec 019 S-8): they move money in the balance projection, never the left over */
  transfers?: AccountTransfer[]
  /**
   * The outgo cards of the money flow (spec 019 S-35): a grouping, except that a living item or a subscription with no way
   * of paying said leaves from the card's source (`outgoPlan`). Missing = none.
   */
  outgoCards?: OutgoCard[]
  /**
   * What was really paid (spec 020 D-1): a round's actual takes the place of its amount in the left over (a round paid
   * from the subscription account: only in that account's balance), a subscription charge's only in the balance of the
   * account it leaves — but in the left over when that is the account the salary comes into, which no transfer fills
   * (Q-7, `subOffPay`). Missing or empty = every number as before.
   */
  actuals?: ActualAmount[]
  /**
   * What a month is read from, next to the settings (spec 018 S-3, `ctxOf`): the cards (a card basis is its card's usage
   * period) and the holiday dates (a pay basis starts on the actual pay date). Missing = no cards; no holidays but the
   * ones a function is handed (`off`).
   */
  cards?: Card[]
  off?: ReadonlySet<string>
}
