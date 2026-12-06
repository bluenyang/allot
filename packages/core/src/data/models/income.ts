/** A regular income (spec 014 S-2). The salary is not one: it is `Settings.netPay` on `Settings.payDay`. */
export interface IncomeItem {
  id: string
  name: string
  cycle: 'monthly' | 'yearly'
  /** 1–12 for a yearly income, null for a monthly one */
  month?: number | null
  /** day of the month (past the month's end = its last day) */
  day: number
  /** the expected amount */
  amount: number
  accountId?: string | null
  note?: string
}

/** Money received for one income in one month (spec 014 S-3); `itemId` null = the salary. A month may hold several. */
export interface IncomeReceipt {
  id: string
  itemId: string | null
  ym: string // YYYY-MM
  amount: number
  date?: string | null // YYYY-MM-DD
  note?: string
  /** who wrote it down (spec 020 D-2); the rows from before it are 'manual'. Optional in a body: left out = 'manual' for a new one, the saved one on an update. */
  source?: ActualSource
}

/** Who wrote an actual amount or a receipt down (spec 020 D-1, D-2): from a receipt, by hand, by an agent. Only a record: no sum reads it. */
export type ActualSource = 'receipt' | 'manual' | 'agent'
/** What an actual amount is for (spec 020 D-1): a subscription's charge of a month, a lump-sum spending, one round of any other spending. */
export type ActualSubject = 'sub' | 'spend' | 'round'

/**
 * What was really paid (spec 020 D-1, table `actual_amount`): `amount` (whole KRW, a foreign charge as billed in KRW) in
 * place of the expected amount. The key is `subject` with `subId` + `ym` ('sub': the month whose period holds the charge
 * date), `spendingId` ('spend', a lump sum) or `spendingId` + `roundNo` ('round'); one row per key, a second write for
 * the same key changes the first. `date` is the day it was paid, shown only (no sum reads it).
 */
export interface ActualAmount {
  id: string
  subject: ActualSubject
  subId?: string | null
  spendingId?: string | null
  roundNo?: number | null
  ym?: string | null // YYYY-MM, a subscription's month only
  amount: number
  date?: string | null // YYYY-MM-DD
  source: ActualSource
  note?: string
}

/** Money that came in once ("기타", spec 014 S-4); it counts in the month of `date`. */
export interface IncomeExtra {
  id: string
  date: string // YYYY-MM-DD
  name: string
  amount: number
  note?: string
}
