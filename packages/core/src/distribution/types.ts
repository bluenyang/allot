import type { AllocationKind, AllocationTarget, Phase } from '../data/types.ts'

export interface AllocRow {
  key: string // target id
  name: string
  kind: AllocationKind
  amount: number
  detail: string
  /**
   * A 나가는 만큼 target that sends its account's card money (spec 019 S-26): `card` = the card spendings and refills of
   * that account (already off the left over), `base` = the rest of its amount (what a month adjustment takes the place
   * of); `amount` = the two added up. Absent when it sends no card money that month.
   */
  along?: { base: number; card: number; cover?: number }
}

/**
 * What one account gets in a month for the bills paid from it (spec 018 S-6, the allocation table's paying-account
 * block), in parts: `subscriptions` = the subscription transfer, when the subscriptions target is linked to the account;
 * `card` = the month's rounds paid through its cards (the card bills the month counts, `roundYm`); `refill` = the
 * month's buffer refills through its cards; `total` = the three added up.
 */
export interface Payout {
  accountId: string
  subscriptions: number
  card: number
  refill: number
  total: number
}

export interface Distribution {
  phase: Phase | null
  rows: AllocRow[]
  remainder: number // what the remainder target gets (negative = short)
  living: number
  subscriptions: number
  /** the remainder target, if the user defined one */
  remainderTarget: AllocationTarget | null
  /**
   * What goes to each paying account that month (spec 018 S-6): one entry per account that is a card's paying account
   * or the subscriptions target's account and gets something, in the order of the account list. The rows and the remainder do not change with it: `card`
   * and `refill` are the part of the month's spendings (already off the remainder) that goes through that account, and
   * `subscriptions` repeats the subscriptions row.
   */
  payouts: Payout[]
  /**
   * Of the month's card bills and refills (off the left over, `spendRemainder`), what 나가는 만큼 targets send to their
   * accounts (spec 019 S-26, the rows' `along.card`): it is in those rows' amounts, so the remainder does not take it off again;
   * and the card money a regular transfer into such an account pays (`along.cover` — read it from the plan, `coverInto`:
   * a row of 0 is left out; review rc2-r6 F-1, rc2-r6f F-1), which the left over
   * does not pay at all.
   * Left out when no target carries any (0).
   */
  alongCard?: number
  /** what leaves the pay account and no target sends (spec 019 S-31, `outgoPlan().payOut`): off the left over. Left out when 0. */
  payOut?: number
  /** of `payOut`, its regular transfers out: money sent (보냄), not spending (rc2-13c). Left out when 0. */
  payOutSent?: number
  /** of `payOut`, the living items of outgo cards on the pay account (spec 019 S-35): the bar's living part. Left out when 0. */
  payOutLiving?: number
}

/** One thing a 나가는 만큼 target pays for in a month (spec 019 S-26, the box's parts): each from the data, with its date. */
export interface OutItem {
  /**
   * 'sub': a subscription at its month's share (`transferAt`: a yearly one a twelfth, in KRW at the rate); 'round': the
   * subscriptions' round-up and currency buffer; 'spendSubs': one-off spendings paid from the subscription account;
   * 'card': a card's spendings and refills the month counts (its subscriptions are 'sub' items); 'transfer': a regular
   * transfer out; 'living': a living item; 'transferIn': a regular transfer from another account into its account that
   * month, which pays that much of what leaves it (review rc2-r6 F-1) — a negative amount.
   */
  kind: 'sub' | 'round' | 'spendSubs' | 'card' | 'transfer' | 'living' | 'transferIn'
  /** the row it is (subscription, card, transfer, living item); '' for 'round' and 'spendSubs' */
  id: string
  name: string
  amount: number
  /** the day it leaves: a subscription's charge (a card's: the card's bill), the card's bill date, the transfer's date */
  date?: string
  /** a subscription paid with a card: that card */
  cardId?: string
}

/**
 * What a 나가는 만큼 target gets in a month (spec 019 S-26): `own` = all but the card money, `card` = the card spendings and
 * refills (off the left over already), `items` its parts. A regular transfer into its account from another account pays
 * part of what leaves it (review rc2-r6 F-1): it comes off `own` first, then off `card`; `cover` = the card money it pays
 * that way (so the pay account does not send that card money, and the left over keeps it).
 */
export interface TargetOutgo {
  own: number
  card: number
  cover?: number
  items: OutItem[]
}

/** One charge, round or refill of a card's bill (spec 019 S-27, the card's box). */
export interface BillItem {
  kind: 'sub' | 'spend' | 'refill'
  id: string
  name: string
  amount: number
  date: string
  /**
   * A subscription charge: what was really charged, when written down (spec 020 D-3). `amount` stays the expected charge
   * (what is sent for it); the difference is the account's (`actualDiffs`).
   */
  actual?: number
  /**
   * A subscription charge that leaves the account the salary comes into, which no transfer fills (spec 019 S-31): its
   * actual is off the left over (`payOut`), like a spending paid from the salary account (spec 020 Q-7), not the account's.
   */
  offPay?: true
}

/**
 * A card's bill counted in month `ym` (spec 019 S-27): one card on the map, named by the card, on its bill date, leaving
 * its paying account. `subs` are the subscription charges on it (each at the plan of its own date, in KRW at the rate),
 * `spend` the card rounds and `refill` the buffer refills the month counts (`roundYm`, `spendingIn`); `carrier` = the
 * 나가는 만큼 target of the paying account, if any (else the spend and refills come from the pay account, off the left over).
 */
export interface CardBill {
  cardId: string
  accountId: string
  date: string
  subs: number
  spend: number
  refill: number
  items: BillItem[]
  carrier?: string
  /** who sends the money of its subscriptions: the carrier, else the subscriptions target (the subscriptions of an account nobody carries go with it) */
  subsBy?: string
}

/** The subscriptions paid straight from an account (not with a card) in month `ym`, each charge on its own date. */
export interface SubsOut {
  accountId: string | null
  /** the target that sends their money; none for the account the salary comes into (S-31: off the left over) */
  carrier?: string
  amount: number
  date: string
  items: BillItem[]
}

/** What leaves the account the salary comes into in a month (spec 019 S-31): off that month's left over, no target sends it. */
export interface PayOut {
  total: number
  /** of `total`, the regular transfers out: money sent to another account (보냄, rc2-13c), not spending */
  sent: number
  /** of `total`, the living items of outgo cards on it (spec 019 S-35): spending, in the living colour */
  living: number
  /**
   * its regular transfers out (kind 'transfer'), the subscriptions paid straight from it and those on the cards it pays
   * (kind 'sub'), and the living items of an outgo card attached to it or to an income card (kind 'living', spec 019 S-35;
   * on the transfer date)
   */
  items: {
    kind: 'transfer' | 'sub' | 'living'
    id: string
    name: string
    amount: number
    date: string
    cardId?: string
    expected?: number
  }[]
}

export interface OutgoPlan {
  carriers: Map<string, string>
  /** what each 나가는 만큼 target gets, by target id (targets that get nothing are left out) */
  byTarget: Record<string, TargetOutgo>
  cards: CardBill[]
  subs: SubsOut[]
  /** what leaves the pay account and no target carries (S-31) */
  payOut: PayOut
}
