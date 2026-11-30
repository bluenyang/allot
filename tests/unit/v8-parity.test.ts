// V-8 (the canvas comparison of 0.1.10-rc.2): the small rules behind 현황's and 돈의 흐름's look that the boards
// NextHome / NextFlow set (test/rc2 v8-compare c1 … c11).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { phaseColors } from '../../src/components/ui/tone'

test('(c2) a phase chip takes its colours by the phase number: 1 grey, 2 green, 3 slate, then again', () => {
  const grey = { background: 'var(--fill)', color: 'var(--text-2)' }
  const green = { background: 'var(--primary-soft)', color: 'var(--primary-text)' }
  const slate = { background: 'var(--phase3-soft)', color: 'var(--phase3-text)' }
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(phaseColors), [grey, green, slate, grey, green, slate])
  assert.deepEqual(phaseColors(0), grey, 'no number reads as the first')
})

test('(c6) a legend amount is in 만 to one decimal, as the kit writes it (89만, 48.8만)', async () => {
  const { manLegend } = await import('../../src/lib/format')
  assert.equal(manLegend(890_000, 'ko'), '89만')
  assert.equal(manLegend(488_000, 'ko'), '48.8만')
  assert.equal(manLegend(890_400, 'ko'), '89만', 'rounded to 1,000 won first')
  assert.equal(manLegend(12_345_678, 'ko'), '1,234.6만')
  assert.equal(manLegend(488_000, 'en'), '48.8×10K')
})

test('(rc2-6b) with a pay basis the month field\'s this month is the app\'s month, not the calendar month', async () => {
  const { readFileSync } = await import('node:fs')
  const { DEFAULT_SETTINGS } = await import('../../src/data/defaults')
  const { monthCtx, todayIn, ymd, ymOf, ymOfDate } = await import('../../src/lib/calc')
  const { thisYm } = await import('../../src/lib/month')
  const { store } = await import('../../src/lib/store')
  store.preferences.timezone = 'Asia/Seoul'
  store.cards = []
  const today = ymd(todayIn('Asia/Seoul'))
  const calendar = ymOf(todayIn('Asia/Seoul'))
  // a pay day that puts today in another month's period than the calendar's (one exists for every day of the month)
  const settingsOf = (payDay: number) => ({ ...DEFAULT_SETTINGS, payDay, transferDay: payDay, billingDay: 14, monthBasis: 'pay' as const })
  const payDay = Array.from({ length: 28 }, (_, i) => i + 1).find((d) => ymOfDate(today, monthCtx(settingsOf(d), [], new Set())) !== calendar)
  assert.ok(payDay, 'some pay day makes the app month differ from the calendar month')
  store.settings = settingsOf(payDay!)
  const app = ymOfDate(today, monthCtx(store.settings, [], new Set()))
  assert.notEqual(app, calendar)
  assert.equal(thisYm(), app, 'this month of the basis')
  // MonthField's '지금' and '이번 달로' read this month of the basis (thisYm), never the calendar month (ymOf(localToday()))
  const src = readFileSync(new URL('../../src/components/ui/MonthField.vue', import.meta.url), 'utf8')
  assert.match(src, /const now = computed\(\(\) => \(parseYm\(props\.now\) \? props\.now! : thisYm\(\)\)\)/)
  assert.doesNotMatch(src, /ymOf\(localToday\(\)\)/)
  store.settings = { ...DEFAULT_SETTINGS }
})

test('(rc2-6b) a share above 0 and under 0.5% reads "1% 미만", as the canvas legends', async () => {
  const { shareText } = await import('../../src/lib/format')
  assert.equal(shareText(10_000, 3_000_000, 'ko'), '1% 미만')
  assert.equal(shareText(10_000, 3_000_000, 'en'), 'under 1%')
  // rc2-10 item 9: one rule — above 0 and under 1% is '1% 미만' (was: '1%' for 0.5%, which rounded up)
  assert.equal(shareText(15_000, 3_000_000, 'ko'), '1% 미만', '0.5% is under 1%')
  assert.equal(shareText(0, 3_000_000, 'ko'), '0%', 'nothing is 0%')
  assert.equal(shareText(560_000, 3_000_000, 'ko'), '19%')
  assert.equal(shareText(5, 0, 'ko'), '0%', 'no whole')
})

test('(rc2-6f) 일정\'s event editor stays on the calendar month (spec 018 S-3): the new event, the emptied field and its \'지금\' / \'이번 달로\' (A-81)', async () => {
  const { readFileSync } = await import('node:fs')
  const src = readFileSync(new URL('../../src/components/EventEditor.vue', import.meta.url), 'utf8')
  assert.match(src, /const now = ymOf\(localToday\(\)\)/)
  assert.match(src, /when: now/)
  assert.equal((src.match(/:placeholder="now" :now="now"/g) ?? []).length, 3)
  const mf = readFileSync(new URL('../../src/components/ui/MonthField.vue', import.meta.url), 'utf8')
  assert.match(mf, /const now = computed\(\(\) => \(parseYm\(props\.now\) \? props\.now! : thisYm\(\)\)\)/)
})

test('(rc2-6c) a legend amount under 5,000 won is written in won, never "0만"', async () => {
  const { manLegend } = await import('../../src/lib/format')
  assert.equal(manLegend(400, 'ko'), '₩400')
  assert.equal(manLegend(4_999, 'ko'), '₩4,999')
  assert.equal(manLegend(5_000, 'ko'), '0.5만')
  assert.equal(manLegend(400, 'en'), '₩400')
  for (const n of [1, 499, 500, 4_999, 5_000, 10_000]) assert.notEqual(manLegend(n, 'ko'), '0만', String(n))
})

test('(rc2-6g) a split ratio the user set reads as set (pctOf, as the budget pages), not as a rounded share', async () => {
  const { pctOf } = await import('../../src/lib/budget-page')
  assert.equal(`${pctOf(0.004)}%`, '0.4%')
  assert.equal(`${pctOf(0.3)}%`, '30%')
  assert.equal(`${pctOf(0.3333)}%`, '33.33%')
  const { readFileSync } = await import('node:fs')
  for (const f of ['../../src/pages/Flow.vue', '../../src/components/FlowBox.vue']) assert.doesNotMatch(readFileSync(new URL(f, import.meta.url), 'utf8'), /shareText\(s\.ratio/)
})
