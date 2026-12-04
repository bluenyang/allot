// 현황 rebuilt from the design system kit (0.1.10 UI rebuild, spec 019 S-13, S-14; spec 023 R-4: 이달 숫자 · 할 일 ·
// 다가오는 7일 only). The four numbers answer 들어옴 − 보냄 − 빠짐 = 여유 with the bar; each number tile opens what makes it in
// the large dialog (a bottom sheet on a phone); every input opens in a dialog. The tests that write (the salary's actual
// amount, 기록 추가, the check items) put back what they wrote.
import { expect, test, type Page } from '@playwright/test'

const MARK = `E2E-${Date.now().toString(36)}`
// spec 022: the page head (title, month, CSV, 기록 추가) and the kit's stat tiles (.stat: label, .stv value, .sts line);
// spec 023: a tile is one button that opens what the number is made of in the detail dialog
const kpi = (page: Page, k: 'inc' | 'send' | 'out' | 'rest') => page.locator(`[data-testid="home-summary"] [data-kpi="${k}"]`)
const panel = (page: Page) => page.getByTestId('detail-dialog')
const open = async (page: Page, path = '/') => { await page.goto(path); await page.getByTestId('home').waitFor() }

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
  const row = page.getByTestId('home-checks').getByRole('listitem').filter({ hasText: `${MARK} check` })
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
  expect(await page.locator('main .card h2').first().evaluate((e) => getComputedStyle(e).wordBreak)).toBe('keep-all')
  // spec 022: the kit's stat tiles go two to a line on a phone (the design's phone board; one per line before)
  const boxes = await Promise.all((['inc', 'send', 'out'] as const).map((k) => kpi(page, k).boundingBox()))
  expect(Math.round(boxes[1]!.y)).toBe(Math.round(boxes[0]!.y))
  expect(boxes[1]!.x).toBeGreaterThan(boxes[0]!.x + boxes[0]!.width - 1)
  expect(boxes[2]!.y).toBeGreaterThan(boxes[0]!.y + boxes[0]!.height - 1)
  expect(boxes[1]!.x + boxes[1]!.width).toBeLessThanOrEqual(390)
  await kpi(page, 'rest').click()
  const sheet = panel(page).getByRole('dialog')
  await expect(sheet).toBeVisible()
  // a bottom sheet: it sits on the bottom edge, full width
  const b = (await sheet.boundingBox())!
  expect(Math.round(b.y + b.height)).toBeGreaterThanOrEqual(843)
  expect(b.width).toBeGreaterThan(380)
  await sheet.getByRole('button', { name: '닫기' }).last().click()
  await expect(panel(page)).toHaveCount(0)
})

test('(spec 023 R-4) 현황 is the numbers, 할 일 and 다가오는 7일 only; a tile opens its detail; a check item is added, done and deleted on the card', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page)
  await expect(page.getByTestId('home-summary')).toBeVisible()
  await expect(page.getByTestId('home-where')).toBeVisible()
  await expect(page.getByTestId('home-todo')).toBeVisible()
  await expect(page.getByTestId('home-next')).toBeVisible()
  // what left: the tabs, the aside, the transfer and left-over cards
  await expect(page.getByRole('tab')).toHaveCount(0)
  await expect(page.locator('main aside')).toHaveCount(0)
  await expect(page.getByTestId('home-auto')).toHaveCount(0)
  // the tile is one button: no 자세히 word; it opens the detail dialog, and ?box= is kept for links
  await expect(kpi(page, 'send')).not.toContainText('자세히')
  await kpi(page, 'send').click()
  await expect(panel(page)).toBeVisible()
  await expect(page).toHaveURL(/box=send/)
  await panel(page).getByRole('button', { name: '닫기' }).last().click()
  await expect(panel(page)).toHaveCount(0)
  // the next 7 days: the 일정 screen opens from the ↗ button
  await expect(page.getByTestId('home-next-open')).toHaveAttribute('aria-label', '일정 열기')
  // a payment's line writes its actual amount (the receipt button opens the actual-amount dialog)
  const payLine = page.getByTestId('home-next').locator('[data-next="sub"], [data-next="spend"]').first()
  if (await payLine.count()) {
    await payLine.getByRole('button').last().click()
    const act = page.getByRole('dialog', { name: /실제 금액/ })
    await expect(act).toBeVisible()
    await act.getByRole('button', { name: '닫기' }).first().click()
    await expect(act).toHaveCount(0)
  }

  // 확인할 것: added with the card's +, done, deleted
  await page.getByTestId('home-add-check').click()
  const dlg = page.getByRole('dialog', { name: '확인할 것 추가' })
  await dlg.getByLabel('내용').fill(`${MARK} card check`)
  await dlg.getByRole('button', { name: '저장', exact: true }).click()
  await expect(dlg).toBeHidden()
  const row = page.getByTestId('home-checks').getByRole('listitem').filter({ hasText: `${MARK} card check` })
  await expect(row).toBeVisible()
  await row.getByRole('switch').click()
  await expect(row.getByRole('switch')).toHaveAttribute('aria-checked', 'true')
  await row.getByRole('button', { name: `${MARK} card check 수정` }).click()
  await page.getByRole('dialog', { name: '확인할 것 수정' }).getByRole('button', { name: '삭제' }).click()
  await page.getByRole('dialog', { name: /삭제할까요/ }).getByRole('button', { name: '삭제' }).click()
  await expect(row).toHaveCount(0)
})

