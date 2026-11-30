// rc2-10 (after W-18, spec 019 S-25…S-28): what the PM saw on W-18's screens and the leftover list. Every date and
// amount comes from the made-up data below (S-28: nothing fixed to a day). No database.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_SETTINGS } from '../../src/data/defaults'
import type { Card, Settings } from '../../src/data/types'
import { cardBillsIn, monthCtx } from '../../src/lib/calc'
import { store } from '../../src/lib/store'
import { calendarEvents } from '../../src/lib/calendar-events'

const S: Settings = { ...DEFAULT_SETTINGS, netPay: 3_000_000, payDay: 25, transferDay: 26, billingDay: 10 }
const card = (id: string, billingDay: number | null, over: Partial<Card> = {}): Card => ({ id, name: `Card ${id}`, last4: '', accountId: null, billingDay, ...over })
const none: ReadonlySet<string> = new Set()

test('item 1: the head\'s card bill is each card\'s own date, never the settings\' day alone; no card, nothing', () => {
  const ctx = monthCtx(S, [], none)
  assert.deepEqual(cardBillsIn([], '2026-12', S, ctx), [])
  // one card billing on the 7th (the settings say the 10th): the bill December's money pays, on the card's day
  const lastDay = (date: string) => new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0).getDate()
  for (const day of [7, 25, 1, 14, 31]) {
    const all = cardBillsIn([card('a', day)], '2026-12', S, ctx)
    assert.equal(all.length, 1)
    const at = all[0]!.at
    assert.equal(Number(at.date.slice(8)), Math.min(day, lastDay(at.date)), `day ${day}: ${at.date}`)
  }
  // a card with no day of its own takes the settings' day: that is still the card's bill
  assert.equal(cardBillsIn([card('a', null)], '2026-12', S, ctx)[0]!.at.date.slice(8), '10')
  // several: nearest first, every card listed
  const two = cardBillsIn([card('late', 25), card('early', 7)], '2026-12', S, ctx)
  assert.equal(two.length, 2)
  assert.ok(two[0]!.at.date <= two[1]!.at.date, two.map((x) => x.at.date).join(' '))
  assert.deepEqual(new Set(two.map((x) => x.card.id)), new Set(['late', 'early']))
  // a weekend: the billing rule moves the card's date (2027-02-07 is a Sunday)
  const moved = cardBillsIn([card('a', 7)], '2027-01', { ...S, billingShift: 'after' }, monthCtx({ ...S, billingShift: 'after' }, [], none))[0]!
  assert.equal(moved.at.nominal.slice(8), '07')
  assert.equal(moved.at.shifted, moved.at.date === moved.at.nominal ? null : 'after')
})

test('item 1: the calendar draws a card bill per card on its own day, named by the card; none without a card', () => {
  const keep = { cards: store.cards, settings: { ...store.settings } }
  try {
    Object.assign(store.settings, { payDay: 25, transferDay: 26, billingDay: 10, payShift: 'none', transferShift: 'none', billingShift: 'none' })
    store.cards = []
    assert.deepEqual(calendarEvents('2026-11-01', '2026-12-01').filter((e) => e.kind === 'billing'), [])
    store.cards = [card('a', 7), card('b', 25)]
    const bills = calendarEvents('2026-11-01', '2026-12-01').filter((e) => e.kind === 'billing').map((e) => [e.date, e.title])
    assert.deepEqual(bills, [['2026-11-07', '카드 결제 Card a'], ['2026-11-25', '카드 결제 Card b']])
  } finally {
    store.cards = keep.cards
    Object.assign(store.settings, keep.settings)
  }
})
