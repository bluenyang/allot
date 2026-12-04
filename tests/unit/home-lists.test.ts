// 현황's 다가오는 7일 (spec 023 R-4, D-5, Q-2): the payments due and the calendar's dated events in one list by date.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nextDays, type DuePay } from '../../src/lib/home-lists'
import type { CalEvent } from '../../src/lib/calendar-events'
import type { Subscription } from '../../src/data/types'

const sub = (id: string): Subscription => ({ id, name: id, plan: 'p', amount: 10_000, currency: 'KRW', cycle: 'monthly', vat: 0, status: 'active', category: 'tool', path: 'direct', nextDate: '2026-12-08', verified: false }) as Subscription
const pay = (id: string, date: string): DuePay => ({ kind: 'sub', key: id, date: new Date(`${date}T00:00:00`), sub: sub(id), krw: 10_000, dday: 0 })
const ev = (date: string, kind: CalEvent['kind'], title: string): CalEvent => ({ date, kind, title })

test('spec 023 D-5: the payments and the dated events of the next 7 days, by date; charges, rounds and holidays only once', () => {
  const r = nextDays(
    [pay('video', '2026-12-08'), pay('music', '2026-12-05'), pay('far', '2026-12-20')],
    [ev('2026-12-06', 'pay', '월급'), ev('2026-12-05', 'sub', 'music'), ev('2026-12-07', 'holiday', 'h'), ev('2026-12-11', 'transfer', '분배'), ev('2026-12-12', 'change', 'c'), ev('2026-12-04', 'pay', 'past')],
    '2026-12-05')
  assert.equal(r.nearest, false)
  assert.deepEqual(r.rows.map((x) => [x.date, x.kind, x.name]), [['2026-12-05', 'sub', 'music'], ['2026-12-06', 'pay', '월급'], ['2026-12-08', 'sub', 'video'], ['2026-12-11', 'transfer', '분배']])
  assert.ok(r.rows[0]!.pay, 'a payment keeps its DuePay (its actual amount is written from the row)')
})

test('spec 023 Q-2: nothing in the 7 days shows the nearest one after them, alone', () => {
  const r = nextDays([pay('far', '2026-12-20')], [ev('2026-12-25', 'pay', '월급')], '2026-12-05')
  assert.equal(r.nearest, true)
  assert.deepEqual(r.rows.map((x) => x.name), ['far'])
  assert.deepEqual(nextDays([], [], '2026-12-05'), { rows: [], nearest: false })
})
