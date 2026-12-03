// 현황 rebuilt from the design system kit (0.1.10 UI rebuild, spec 019 S-13, S-14; replaces home3s.spec.ts, which tested
// the removed screen). The hero card answers 들어옴 − 보냄 − 빠짐 = 여유 with the bar; each number's 자세히 opens what
// makes it in the info box; the tabs follow; every input opens in a dialog. The tests that write (the salary's actual
// amount, 기록 추가) put back what they wrote.
import { expect, test, type Page } from '@playwright/test'

const MARK = `E2E-${Date.now().toString(36)}`
// spec 022: the page head (title, month, CSV, 기록 추가) and the kit's stat tiles (.stat: label, 자세히, .stv value, .sts
// line) in place of the hero card; the aside shows what a chosen number is made of (InfoPanel) or, with none, the to-dos
const kpi = (page: Page, k: 'inc' | 'send' | 'out' | 'rest') => page.locator(`[data-testid="home-summary"] [data-kpi="${k}"]`)
const panel = (page: Page) => page.locator('main aside[data-box]')
const tileValue = async (page: Page, k: 'inc' | 'send' | 'out' | 'rest') => digits(await kpi(page, k).locator('.stv').innerText())
const digits = (s: string) => Number(s.replace(/[^\d−-]/g, '').replace('−', '-'))
const open = async (page: Page, path = '/') => { await page.goto(path); await page.getByTestId('home').waitFor() }

test('the hero: title, month, basis, dates, 들어옴 − 보냄 − 빠짐 = 여유 and the bar', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page)
  const h = page.getByTestId('home')
  await expect(h.locator('h1').first()).toHaveText('현황')
  await expect(h.getByTestId('home-basis')).toHaveText(/받은 돈 기준|월급 전 · 예상 금액으로|일부는 예상 금액으로/)
  await expect(h).toContainText('월급')
  await expect(h).toContainText('분배')
  const csv = h.getByRole('button', { name: /CSV로 내려받기$/ })
  await expect(csv).toBeVisible()
  await expect(h.getByRole('button', { name: '기록 추가' })).toBeVisible()
  const [i, s, o, r] = [await tileValue(page, 'inc'), await tileValue(page, 'send'), await tileValue(page, 'out'), await tileValue(page, 'rest')]
  expect(i - s - o).toBe(r)
  await expect(kpi(page, 'rest')).toContainText('들어옴 − 보냄 − 빠짐') // the tile says how it is made (was "보내고 남음 ₩…")
  const bar = h.getByRole('group', { name: /들어온 돈 나눔/ })
  await expect(bar).toBeVisible()
  // the bar has the tiles' parts only (user, 2026-12-03: fewer colours): 보냄 · 빠짐 · 여유, in that order; the labels
  // inside 보냄 are lines of its tooltip
  const parts = await bar.getByRole('img').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''))
  expect(parts.length).toBeGreaterThan(0)
  expect(parts.length).toBeLessThanOrEqual(3)
  const names = parts.map((x) => x.split(' ')[0])
  expect(['보냄', '빠짐', '여유'].filter((x) => names.includes(x))).toEqual(names)
  if (s > 0) {
    expect(parts[0]).toContain(`보냄 ₩${s.toLocaleString('ko-KR')}`)
    expect(parts[0]).toMatch(/\n(생활|구독|저축|투자|기타) ₩/)
  }
  // CSV downloads the month's summary
  const dl = page.waitForEvent('download')
  await csv.click()
  expect((await dl).suggestedFilename()).toMatch(/^allot-summary-\d{4}-\d{2}\.csv$/)
})

test('each number opens what makes it in the info box, and closes again', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page)
  await expect(panel(page)).toHaveAttribute('data-box', '')
  for (const [k, title] of [['inc', '들어온 돈'], ['send', '보내는 돈'], ['out', '이 달 지출'], ['rest', '여유']] as const) {
    await kpi(page, k).getByRole('link', { name: /자세히/ }).click()
    await expect(panel(page)).toHaveAttribute('data-box', k)
    await expect(panel(page).getByRole('heading', { level: 2 })).toHaveText(title)
  }
  // 여유 in the box is the tile's
  await expect(panel(page).getByTestId('box-rest')).toHaveText(await kpi(page, 'rest').locator('.stv').innerText())
  await panel(page).getByRole('button', { name: '닫기' }).click()
  await expect(panel(page)).toHaveAttribute('data-box', '')
  await kpi(page, 'inc').getByRole('link', { name: /자세히/ }).click()
  await expect(panel(page).getByRole('link', { name: /수입/ }).first()).toHaveAttribute('href', '/income')
})

// spec 022: the home's tabs are 예정 / AI 제안 / 확인할 것 / 고정 지출 추이 (no '이번 달' tab); the month's rows are the
// card 이번 달 자동이체, each row still opening its page
test('이번 달 rows open their menu; the tabs show their lists', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page)
  const tabs = page.getByRole('tablist', { name: '현황 보기' }).getByRole('tab')
  await expect(tabs).toHaveText([/^예정/, /^AI 제안/, /^확인할 것/, /^고정 지출 추이/])
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true')
  const rows = page.getByTestId('home-auto').getByRole('button')
  expect(await rows.count()).toBeGreaterThan(0)
  await expect(page.getByTestId('rest-note')).toContainText('여유')
  // the 여유 card says where the 여유 goes (it was "<target> 나누기")
  await expect(page.getByRole('heading', { name: /^(여유가 가는 곳|모자람)$/ })).toBeVisible()
  await page.getByRole('tab', { name: /^예정/ }).click()
  await expect(page.getByRole('list', { name: '결제 예정' })).toBeVisible()
  await expect(page.getByTestId('left-after')).toBeVisible()
  await page.getByRole('tab', { name: /^AI 제안/ }).click()
  await expect(page.getByText('AI가 올린 변경 제안이에요', { exact: false })).toBeVisible()
  await page.getByRole('tab', { name: /^확인할 것/ }).click()
  await expect(page.getByRole('list', { name: '확인할 것' })).toBeVisible()
  await page.getByRole('tab', { name: /^고정 지출 추이/ }).click()
  await expect(page.getByTestId('home-trend')).toBeVisible()
  const first = rows.first()
  await first.click()
  await expect(page).toHaveURL(/\/(living|spend\/subs|saving|invest|flow)/)
})

test('월급 받은 금액: the dialog saves the actual amount and puts it back (spec 020 R-5)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, '/?box=inc')
  const salary = panel(page).locator('[data-income="salary"]')
  // its mark, not any text with 예상 in it ("예상보다 −20,000" is under a confirmed amount)
  test.skip(!(await salary.locator('.mk.est').count()), 'the salary of this month is already written: nothing to put back')
  await page.getByTestId('home-salary').click()
  const dlg = page.getByRole('dialog', { name: /실제 금액 넣기 · 월급/ })
  await expect(dlg).toBeVisible()
  // as before the rebuild: the source starts at 직접 입력, an empty amount is refused with the old message
  await expect(dlg.getByText('직접 입력', { exact: true })).toBeVisible()
  let posts = 0
  const count = (r: { method(): string; url(): string }) => { if (r.method() === 'POST' && r.url().includes('/api/income-receipts')) posts++ }
  page.on('request', count)
  await dlg.locator('input').first().fill('')
  await dlg.getByRole('button', { name: '저장', exact: true }).click()
  await expect(dlg.getByRole('alert')).toHaveText('금액을 적어 주세요')
  expect(posts).toBe(0)
  page.off('request', count)
  await dlg.locator('input').first().fill('1234567')
  await expect(dlg.getByRole('alert')).toHaveCount(0)
  await expect(dlg.getByText('무엇이 바뀌나')).toBeVisible()
  const saved = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/api/income-receipts'))
  await dlg.getByRole('button', { name: '저장', exact: true }).click()
  expect((await saved).ok()).toBe(true)
  await expect(dlg).toBeHidden()
  await expect(salary).toContainText('₩1,234,567')
  await expect(salary.getByText('확인됨')).toBeVisible()
  // back to 예상
  await page.getByTestId('home-salary').click()
  const gone = page.waitForResponse((r) => r.request().method() === 'DELETE' && r.url().includes('/api/income-receipts'))
  // the salary's revert reads 아직 안 들어옴, as before the rebuild
  await page.getByRole('dialog').getByRole('button', { name: '아직 안 들어옴' }).click()
  expect((await gone).ok()).toBe(true)
  await expect(salary.getByText('예상')).toBeVisible()
})

test('기록 추가: a check item is saved, edited away with the question; an event takes a month range as before', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page)
  await page.getByRole('button', { name: '기록 추가' }).click()
  let dlg = page.getByRole('dialog', { name: '기록 추가' })
  // nothing typed: the old message, nothing saved
  await dlg.getByRole('button', { name: '저장', exact: true }).click()
  await expect(dlg.getByRole('alert')).toHaveText('내용을 입력해 주세요.')
  await dlg.getByLabel('내용').fill(`${MARK} check`)
  await dlg.getByRole('button', { name: '저장', exact: true }).click()
  await expect(dlg).toBeHidden()
  await page.getByRole('tab', { name: /^확인할 것/ }).click()
  const row = page.getByRole('listitem').filter({ hasText: `${MARK} check` })
  await expect(row).toBeVisible()
  // done on, from the server
  await row.getByRole('switch').click()
  await expect(row.getByRole('switch')).toHaveAttribute('aria-checked', 'true')
  await row.getByRole('button', { name: `${MARK} check 수정` }).click()
  await page.getByRole('dialog', { name: '확인할 것 수정' }).getByRole('button', { name: '삭제' }).click()
  await page.getByRole('dialog', { name: /삭제할까요/ }).getByRole('button', { name: '삭제' }).click()
  await expect(row).toHaveCount(0)

  // an event with a month range (the field is text, as before: 2027-01~02 is taken)
  await page.getByRole('button', { name: '기록 추가' }).click()
  dlg = page.getByRole('dialog', { name: '기록 추가' })
  await dlg.getByRole('radio', { name: /^일정/ }).click()
  await dlg.getByLabel('제목').fill(`${MARK} event`)
  await dlg.getByLabel('날짜 또는 월').fill('2027-01~02')
  await dlg.getByRole('button', { name: '저장', exact: true }).click()
  await expect(dlg).toBeHidden()
  const st = await (await page.request.get('/api/state')).json()
  const ev = (st.events as { id: string; title: string; when: string }[]).find((e) => e.title === `${MARK} event`)
  expect(ev?.when).toBe('2027-01~02')
  const del = await page.request.delete(`/api/events/${ev!.id}`, { headers: { origin: new URL(page.url()).origin } })
  expect(del.ok()).toBe(true)
})

test('phone (390): no horizontal scroll, two tiles per line, the number opens as a bottom sheet', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }))
  expect(o.sw).toBeLessThanOrEqual(o.cw)
  // titles break between words, never inside one ("나누 / 기")
  expect(await page.locator('main .scard h2').first().evaluate((e) => getComputedStyle(e).wordBreak)).toBe('keep-all')
  // spec 022: the kit's stat tiles go two to a line on a phone (the design's phone board; one per line before)
  const boxes = await Promise.all((['inc', 'send', 'out'] as const).map((k) => kpi(page, k).boundingBox()))
  expect(Math.round(boxes[1]!.y)).toBe(Math.round(boxes[0]!.y))
  expect(boxes[1]!.x).toBeGreaterThan(boxes[0]!.x + boxes[0]!.width - 1)
  expect(boxes[2]!.y).toBeGreaterThan(boxes[0]!.y + boxes[0]!.height - 1)
  expect(boxes[1]!.x + boxes[1]!.width).toBeLessThanOrEqual(390)
  await kpi(page, 'rest').getByRole('link', { name: /자세히/ }).click()
  await expect(page.locator('aside.fpanel.sheet')).toBeVisible()
  await page.locator('.sheetbg').click({ position: { x: 20, y: 20 } })
  await expect(page.locator('aside.fpanel.sheet')).toHaveCount(0)
})

test('the menu has every board entry in order; a screen not rebuilt is 준비 중', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page)
  const names = await page.locator('aside.side nav').getByRole('link').allInnerTexts()
  expect(names.map((x) => x.replace(/\s*\d+$/, '').trim())).toEqual(['현황', '수입', '자금 흐름', '생활', '지출', '저축', '투자', '일정', '대기 중인 변경', '변경 내역'])
  // spec 022 Q-3: 명세서 분석 and AI 어시스턴트 stay in the menu, in order, with 준비 중 and not pressable; their addresses
  // go to the overview
  for (const [name, path] of [['명세서 분석', '/statements'], ['AI 어시스턴트', '/assistant']] as const) {
    const entry = page.locator('aside.side nav').getByText(name, { exact: true })
    await expect(entry).toBeVisible()
    await expect(page.locator('aside.side nav').getByRole('link', { name })).toHaveCount(0)
    await expect(page.locator('aside.side nav [aria-disabled="true"], aside.side nav [aria-label$="준비 중"]').filter({ hasText: name })).toContainText('준비 중')
    await page.goto(path)
    await expect(page).toHaveURL(/:\d+\/$/)
    await page.getByTestId('home').waitFor()
  }
})
