import type { TransferOnDate } from '../accounts/transfers.ts'
import type { AllocationKind, OutgoCard, OutgoItemType } from '../data/types.ts'
import type { Distribution, OutgoPlan, TargetOutgo } from '../distribution/types.ts'
import type { incomeAt } from '../income/income.ts'
import type { SpendingMonth } from '../spending/outgo.ts'
import type { BarParts, FlowTone } from './tones.ts'

/**
 * A place of the money flow (spec 019 S-11), in one of three columns, in the order the money moves (S-27): 0 = the account
 * the salary comes into (`pay`, on the pay date), 1 = a target of the distribution (`target`; the remainder target too;
 * on the transfer day; or an account whose transfers leave its own balance, `account`), 2 = what leaves an account of column 1 or the pay account, each on its own date: a card's bill
 * (`card`, id `cd:<card>`, named by the card, on its bill date — its subscriptions, spendings and refills in one), the
 * subscriptions paid straight from an account (`subs`, id `sb:<account>`, on the first charge date) and a regular
 * transfer (`transfer`, on its date). Names are the screen's: a node carries ids, a target node its target's name.
 */
export interface FlowNode {
  id: string
  /** the column (S-11 up to W-19: 0, 1, 2; the map of S-32 `Flow.map`: any column, the card it hangs off + 1) */
  col: number
  /**
   * 'account' (id `ac:<account>`, column 1, rc2-11 item 3): an account whose regular transfers leave it this month while
   * no target sends it money that month — the money comes from its own balance, so its ribbons start at the account
   * itself (never at a target with nothing this month). Its amount is what leaves it that way; no ribbon from the pay
   * card; `accountId` is the account, `tone` 'bal'.
   */
  kind: 'pay' | 'target' | 'card' | 'subs' | 'transfer' | 'account' | 'income' | 'outgo'
  amount: number
  tone: FlowTone
  /** target: its id, name, kind and linked account (when that account exists) */
  targetId?: string
  name?: string
  targetKind?: AllocationKind
  accountId?: string | null
  /** target: no account where one is wanted (`unlinkedTargets`'s rule): the screen draws it dashed with '통장 고르기' */
  unlinked?: boolean
  /** subscriptions target: the month's spendings paid from the subscription account, added to its transfer (S-14) */
  addedSpend?: number
  /** the date it moves on (S-27, from the data): the pay date, the transfer day, a card's bill date, a charge, a regular transfer's date */
  date?: string
  /** subs: every day it moves on (each charge's date, in order, each once) — `date` is the first (rc2-10 item 2) */
  dates?: string[]
  /** transfer: the regular transfer */
  transferId?: string
  /** card: the card */
  cardId?: string
  /** income (S-33): 'salary', an income's id, or 'x:<id>' for money that came in once */
  incomeKey?: string
  /** outgo (S-35): the outgo card's id and kind */
  outgoId?: string
  outgoKind?: OutgoCard['kind']
  /** account on the map (S-34): the targets that send to it this month (ids, in the user's order) */
  targetIds?: string[]
  /** the map (S-32): the card it hangs off — an income card, the pay card, an account card */
  source?: string
  /** card, subs: the 나가는 만큼 target that sends its money (S-26); none = it comes from the pay account, off the left over */
  carrier?: string
  /** target: the card money it sends (the row's `along`, S-26) */
  along?: { base: number; card: number }
  /** target in the 나가는 만큼 mode: what it pays for, each part with its date (S-26, `outgoPlan`) */
  outgo?: TargetOutgo
  /**
   * target: money kept in the account the salary comes into (spec 019 S-18) — a fixed target linked to that account or
   * to none. The map draws it inside the pay card, not as a ribbon to an account.
   */
  kept?: true
  /**
   * target: nothing this month (spec 019 S-17) — its amount is 0 (no amount in the phase, a stopped account, …) and no
   * card of column 2 leaves it. The map, the box and 현황 leave it out; the box lists it under '이번 달에 없음'.
   */
  absent?: true
  /**
   * target, absent: stopped long enough ago to be left out of '이번 달에 없음' too (rc2-10 item 10) — past the month after
   * its stop (its own `stopYm` or its account's `stopFrom`), or stopped with no account any more.
   */
  gone?: true
}

/** A ribbon of the money flow: `amount` moves from one node to another (never negative). */
export interface FlowLink {
  from: string
  to: string
  amount: number
  tone: FlowTone
}

export interface Flow {
  ym: string
  nodes: FlowNode[]
  links: FlowLink[]
  /**
   * The month's totals (S-11 KPIs, S-14): `in` = what comes in (the pay), `sent` = what the targets other than the
   * remainder get, `left` = in − sent (보내고 남음), `spend` = the month's spendings off the left over (이 달 지출) that no target carries (S-23),
   * with what leaves the pay account and no target sends (`payOut`, S-31; also on its own), `rest` = left − spend = the
   * distribution's remainder (여유).
   */
  totals: { in: number; sent: number; left: number; spend: number; rest: number; payOut?: number }
  /**
   * the ratio bar's parts (S-11; rc2-10 item 3 — by label, S-25): what the targets of each label get (생활, 구독, 저축,
   * 투자, 기타), the month's spendings no target sends (지출 = `totals.spend`) and the left over (≥ 0)
   */
  parts: BarParts
  /** the month's regular transfers by date (`transfersIn`) */
  transfers: TransferOnDate[]
  /** what leaves each account and who sends it (S-26, `outgoPlan`): the cards' bills, the subscriptions paid from an account */
  plan: OutgoPlan
  /** the map the screen draws (spec 019 S-32, `flowMap`): income, allotment and outgo cards and the ribbons between them */
  map: { cards: FlowNode[]; links: FlowLink[] }
  /** the month of each outgo card (S-35, `outgoCardsAt`) */
  outgo: OutgoCardMonth[]
  /**
   * What was really paid minus what was expected, by the account it leaves (spec 020 D-3, `actualDiffs`): subscription
   * charges and rounds paid from the subscription account. The transfer sends the expected amount, so this much less
   * (more, when negative) stays in that account: the box's 남는 돈 takes it off. Accounts with no difference are left out.
   */
  actualDiff: Record<string, number>
  /** the dates of the month (`periodOf`): a date after its end is next month's (S-27 '다음 달 n일') */
  period: { start: string; end: string }
  /** the account the salary comes into (settings.payAccountId when that account exists), else null: the unnamed pay account */
  payAccountId: string | null
  transferDate: string
  payDate: string
  dist: Distribution
  income: ReturnType<typeof incomeAt>
  spend: SpendingMonth
}

/** One part of an outgo card in a month (spec 019 S-35, its box): an item with its month's amount and date. */
export interface OutgoPart {
  /** the item's type; a deposit card's parts are 'transfer' (a regular transfer into its account) and 'target' (what a target or a Savings / Investment item sends it) */
  type: OutgoItemType | 'transfer' | 'target'
  id: string
  name: string
  amount: number
  /** the date it leaves (a charge, a round, a bill, a transfer); the transfer date for a living item and a target */
  date: string
}
/** An outgo card in a month (spec 019 S-35): what its items come to and the first date of them. */
export interface OutgoCardMonth {
  card: OutgoCard
  /** the account it hangs off (`outgoCardSource`; '' = the unnamed pay account) */
  source: string
  amount: number
  date: string
  parts: OutgoPart[]
}
