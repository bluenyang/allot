// spec 019 S-4: the month and date fields' arithmetic and text (src/components/ui/picker-text.ts).
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addDays, addMonths, dateText, monthGrid, monthText, parseYm, parseYmd, ymFrom } from '../../src/components/ui/picker-text'

test('months: any year, across year ends, the stored form YYYY-MM', () => {
  assert.equal(ymFrom(2031, 13), '2032-01')
  assert.equal(ymFrom(2031, 0), '2030-12')
  assert.equal(addMonths('2031-11', 3), '2032-02')
  assert.equal(addMonths('2031-02', -14), '2029-12')
  assert.deepEqual(parseYm('2031-12'), { y: 2031, m: 12 })
  assert.equal(parseYm('2031-13'), null)
  assert.equal(parseYm(''), null)
})

test('days: real calendar days only; leap years; the 6×7 grid starts on a Sunday', () => {
  assert.ok(parseYmd('2032-02-29'))
  assert.equal(parseYmd('2031-02-29'), null)
  assert.equal(addDays('2031-12-31', 1), '2032-01-01')
  assert.equal(addDays('2032-03-01', -1), '2032-02-29')
  const g = monthGrid(2026, 11) // 2026-11-01 is a Sunday
  assert.equal(g.length, 42)
  assert.equal(g[0]!.ymd, '2026-11-01')
  assert.equal(g[0]!.out, false)
  assert.equal(g[30]!.ymd, '2026-12-01')
  assert.equal(g[30]!.out, true)
  assert.equal(monthGrid(2026, 12)[0]!.ymd, '2026-11-29')
})

test('text in both languages', () => {
  assert.equal(monthText('2026-11', 'ko'), '2026년 11월')
  assert.equal(monthText('2026-11', 'en'), 'Nov 2026')
  assert.match(dateText('2026-11-18', 'ko'), /2026\. 11\. 18\..*수/)
  assert.match(dateText('2026-11-18', 'en'), /Wed.*Nov.*18.*2026/)
})
