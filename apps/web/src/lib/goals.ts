import {
  addYm,
  goalAlerts,
  groupOf,
  itemSent,
  lastBalance,
  maturityAlerts,
  monthMoney,
  needsHolidays,
  sendKind,
  ymd,
  type AccountState,
  type GoalAlert,
} from '@allot/core/calc'
import type { Account, ScheduleItem } from '@allot/core/data/types'
// The goal cards of 대기 중인 변경 (spec 013 S-7, W-8): an account whose projected balance has reached its goal
// asks whether to stop sending to it. The pure parts (the holiday range, what a stop changes) take the state as an
// argument so the unit tests run them without a store; `goalCards` and `goalCount` read the store for the screens
// (the page's cards, the waiting count and the sidebar badge).
// The maturity cards (spec 013 S-15, rc.2) have the same shape: a Savings item whose maturity month has come and which
// still sends. 멈추기 writes its stop month (in the database, revertible); 계속 보내기 is kept with the account's bell marks
// (spec 016 S-1, src/lib/notice-marks.ts: per account and maturity month, not in the change history), so every device agrees.
import { computed } from 'vue'

import { offDays } from './holidays-lazy'
import { marks, saveMarks } from './notice-marks'
import { localToday } from './now'
import { store } from './store'

/**
 * The dates the goal check needs holidays for: from the month before the earliest last balance record of an account with a
 * goal (where its projection starts) to three months after `today` (the stop month is this month or the next). Null when no
 * account has a goal and a record, or when no rule moves a date for holidays (the three dates' or a schedule item's, `needsHolidays`).
 */
export function goalOffRange(
  st: Pick<AccountState, 'accounts' | 'balances' | 'settings'> & {
    schedules?: readonly ScheduleItem[]
  },
  todayYmd: string,
): [string, string] | null {
  if (!needsHolidays(st.settings, st.schedules)) return null
  let first = ''
  for (const a of st.accounts) {
    if (a.goal === null || a.goal === undefined) continue
    const rec = lastBalance(st.balances, a.id)
    if (rec && (!first || rec.date < first)) first = rec.date
  }
  if (!first) return null
  const from = first.slice(0, 7) < todayYmd.slice(0, 7) ? first.slice(0, 7) : todayYmd.slice(0, 7)
  return [`${addYm(from, -1)}-01`, `${addYm(todayYmd.slice(0, 7), 3)}-01`]
}

/**
 * What account `acc` gets in month `ym`: a Savings / Investment item its item amount, any other account what the targets
 * linked to it send — every label that sends (생활 · 구독 · 기타, `sendKind`, rc2-10 item 12), with the card money a 나가는
 * 만큼 target sends to it (the account does get it). A stop ends what the 고정 ones send (S-7; review rc2-r6 F-2: a 나가는
 * 만큼 target keeps sending), so the preview's 'after' keeps the rest.
 */
export function accountSendIn(acc: Account, st: AccountState, ym: string): number {
  const a = st.accounts.find((x) => x.id === acc.id) ?? acc
  // a Savings / Investment item: its item amount, and what targets linked to it send (spec 019 S-37), as any account
  const item = groupOf(a) ? itemSent(a, st, ym) : 0
  const linked = new Set(
    st.targets.filter((t) => sendKind(t) && t.accountId === a.id).map((t) => t.id),
  )
  return (
    item +
    monthMoney(st, ym)
      .dist.rows.filter((r) => linked.has(r.key))
      .reduce((s, r) => s + r.amount, 0)
  )
}

export interface StopPreview {
  /** the first month without the transfer */
  month: string
  /** what the account gets that month: before the stop, after it */
  send: { before: number; after: number }
  /** the remainder of that month: before the stop, after it */
  remainder: { before: number; after: number }
}
/** What "멈추기" changes (S-7): the month's item amount and remainder, worked out on a copy where the account has `stopFrom`. */
export function stopPreview(st: AccountState, alert: GoalAlert): StopPreview {
  const month = alert.stopFrom
  const after: AccountState = {
    ...st,
    accounts: st.accounts.map((a) => (a.id === alert.account.id ? { ...a, stopFrom: month } : a)),
  }
  return {
    month,
    send: {
      before: accountSendIn(alert.account, st, month),
      after: accountSendIn(alert.account, after, month),
    },
    remainder: {
      before: monthMoney(st, month).dist.remainder,
      after: monthMoney(after, month).dist.remainder,
    },
  }
}

/** The goal cards now (read from the store): the alerts, each with what stopping it changes. */
export const goalCards = computed(() => {
  const now = ymd(localToday())
  const range = goalOffRange(store, now)
  const off: ReadonlySet<string> = range
    ? (offDays(store.holidaySets, range[0], range[1]) ?? new Set())
    : new Set()
  return goalAlerts(store, now, off).map((alert) => ({
    alert,
    preview: stopPreview(store, alert),
  }))
})

// ---------- maturity cards (S-15) ----------
/** The key of one maturity the user chose to keep sending past. */
export const maturityKey = (accountId: string, ym: string) => `${accountId}@${ym}`
/** 계속 보내기 on a maturity card: saved with the account's marks; nothing of the plan changes. */
export function keepMaturity(accountId: string, ym: string) {
  void saveMarks({ maturityKept: { add: [maturityKey(accountId, ym)] } })
}

/** The maturity cards now (read from the store): this month's or past maturities still sending, each with what stopping changes. */
export const maturityCards = computed(() => {
  const now = ymd(localToday())
  const s = store.settings
  // only the next transfer month needs the holidays (this month's transfer date)
  const off: ReadonlySet<string> = !needsHolidays(s, store.schedules)
    ? new Set()
    : (offDays(
        store.holidaySets,
        `${addYm(now.slice(0, 7), -1)}-01`,
        `${addYm(now.slice(0, 7), 3)}-01`,
      ) ?? new Set())
  const done = marks.kept
  return maturityAlerts(store, now, off, (id, ym) => done.has(maturityKey(id, ym))).map(
    (alert) => ({ alert, preview: stopPreview(store, alert) }),
  )
})

/** How many goal and maturity cards wait: counted with the AI proposals in 대기 중인 변경 and on the sidebar badge (S-7, S-15). */
export const goalCount = computed(() => goalCards.value.length + maturityCards.value.length)
