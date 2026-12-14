import { addYm, goalAlerts, ymd, ymOf, maturityAlerts } from '@allot/core/calc'
import { buildNotices, type Notice } from '@allot/core/notices'
import { search, type SearchKind } from '@allot/core/search'

import { offDays, accountState, type Data } from './common'

// ---------- search and notifications (spec 013 S-19, S-20) ----------
/** search: the same matching as the header search (src/lib/search.ts), with each row's page in the app. */
export function searchView(d: Data, query: string, kinds?: readonly SearchKind[]) {
  const results = search(
    { ...d, spendings: d.spendings ?? [], livingItems: d.livingItems ?? [], cards: d.cards ?? [] },
    query,
    kinds,
  ).map((h) => ({
    kind: h.kind,
    id: h.id,
    name: h.name,
    ...(h.note ? { note: h.note } : {}),
    matched: h.field,
    page: h.path,
  }))
  return { query, count: results.length, results }
}

const won = (n: number) => `${Math.round(n).toLocaleString('en-US')} KRW`
const when = (dday: number) => (dday <= 0 ? 'today' : dday === 1 ? 'tomorrow' : `in ${dday} days`)
/** One sentence in English for a notification (the bell writes its own in the screen language). */
export function noticeText(n: Notice): string {
  switch (n.kind) {
    case 'proposals':
      return `${n.count} AI proposal(s) wait for the user's confirmation under Pending changes.`
    case 'goals':
      return `${n.count} account(s) reached their goal; the user decides under Pending changes whether to stop sending.`
    case 'maturities':
      return `${n.count} savings item(s) reached maturity and still send; the user decides under Pending changes whether to stop sending.`
    case 'charge':
      return `${n.name} is charged ${won(n.amount)} on ${n.date} (${when(n.dday)}).`
    case 'round':
      return n.how === 'buffer'
        ? `Buffer refill ${n.round}/${n.of} of ${n.name}: ${won(n.amount)} on ${n.date} (${when(n.dday)}).`
        : `Round ${n.round}/${n.of} of ${n.name}: ${won(n.amount)} on ${n.date} (${when(n.dday)}).`
    case 'remainderShort':
      return `Left over (the remainder) of ${n.month} is short by ${won(-n.remainder)}.`
    case 'yearLimit':
      return `${n.name} has ${won(n.contribution)} of its ${won(n.limit)} yearly limit for ${n.year}${n.over ? ' (over the limit)' : ' (90% or more)'}.`
    case 'bufferShort':
      return `The buffer of ${n.name} (${won(n.buffer)}) is short: buffer uses took ${won(n.used)}, ${won(-n.left)} more than it holds.`
    case 'billShort':
      return `${n.name} will hold ${won(n.have)} on ${n.date}, when its cards' bills take ${won(n.need)}: ${won(n.need - n.have)} short (from its last balance record).`
    case 'balanceStale':
      return `The last balance record of ${n.name} is from ${n.lastDate}, ${n.days} days ago: the user should record its balance (the setting balanceStaleDays decides when this shows; 0 = off).`
    case 'balanceAfterBill':
      return `A card bill left ${n.name} on ${n.billDate} and its last balance record is from ${n.lastDate}: the user should record its balance.`
  }
}

/**
 * list_notifications: what the bell lists on `now` (src/lib/notices.ts) — pending proposals (`proposals`, counted by the
 * caller), goal cards and maturity cards (a Savings item due this month or past that still sends, less those the user
 * answered "keep sending" — `marks.maturityKept`, spec 016 S-4), the charges and rounds of the next three days, this
 * month's remainder short, a yearly limit used 90% or more, a buffer short, a card bill short, a balance record that is
 * old or none since a card bill (spec 029) — each with a sentence and `read` (the
 * account's read marks, as the app's bell shows them).
 */
export function notificationList(
  d: Data,
  now: Date,
  proposals: number,
  marks: { read: readonly string[]; maturityKept: readonly string[] } = {
    read: [],
    maturityKept: [],
  },
) {
  const read = new Set(marks.read)
  const kept = new Set(marks.maturityKept)
  const st = accountState(d)
  const today = ymd(now)
  // the holidays to load, by calendar months: from the earliest record, this January or the month before (whichever is
  // first) to the next January (the yearly contribution of a card or pay basis counts by date, so both ends of the year
  // need their holidays; the card bill notice of spec 029 D-3 moves the previous month's billing day too)
  const ym = ymOf(now)
  const firstRec = st.balances.map((b) => b.date.slice(0, 7)).sort()[0]
  const jan = `${ym.slice(0, 4)}-01`
  const nextJan = `${Number(ym.slice(0, 4)) + 1}-01`
  const start = [firstRec, jan, addYm(ym, -1)].filter((x): x is string => !!x).sort()[0]!
  const off = offDays(d, start, addYm(ym, 3) > nextJan ? addYm(ym, 3) : nextJan)
  const goals = goalAlerts(st, today, off)
  const due = maturityAlerts(st, today, off, (id, month) => kept.has(`${id}@${month}`))
  const list = buildNotices(st, today, off, {
    proposals,
    goalAccounts: goals.map((g) => g.account.id),
    maturities: due.map((m) => `${m.account.id}@${m.month}`),
  })
  return {
    date: today,
    notifications: list.map((n) => ({
      ...n,
      ...(n.kind === 'goals'
        ? {
            accounts: goals.map((g) => ({
              accountId: g.account.id,
              name: g.account.name,
              goalMonth: g.month,
              stopFrom: g.stopFrom,
            })),
          }
        : {}),
      ...(n.kind === 'maturities'
        ? {
            accounts: due.map((m) => ({
              accountId: m.account.id,
              name: m.account.name,
              maturityMonth: m.month,
              stopFrom: m.stopFrom,
            })),
          }
        : {}),
      message: noticeText(n),
      read: read.has(n.id),
    })),
  }
}
