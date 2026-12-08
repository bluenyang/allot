// 현황 rebuilt from the design system kit (0.1.10 UI rebuild, spec 019 S-13, S-14; replaces home3s.spec.ts, which tested
// the removed screen). The hero card answers 들어옴 − 보냄 − 빠짐 = 여유 with the bar; each number's 자세히 opens what
// makes it in the info box; the tabs follow; every input opens in a dialog. The tests that write (the salary's actual
// amount, 기록 추가) put back what they wrote.
import { expect, test, type Page } from '@playwright/test'

const MARK = `E2E-${Date.now().toString(36)}`
// spec 022: the page head (title, month, CSV, 기록 추가) and the kit's stat tiles (.stat: label, 자세히, .stv value, .sts
// line) in place of the hero card; the aside shows what a chosen number is made of (InfoPanel) or, with none, the to-dos
const kpi = (page: Page, k: 'inc' | 'send' | 'out' | 'rest') =>
  page.locator(`[data-testid="home-summary"] [data-kpi="${k}"]`)
const panel = (page: Page) => page.locator('main aside[data-box]')
const open = async (page: Page, path = '/') => {
  await page.goto(path)
  await page.getByTestId('home').waitFor()
}

test('월급 받은 금액: the dialog saves the actual amount and puts it back (spec 020 R-5)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, '/?box=inc')
  const salary = panel(page).locator('[data-income="salary"]')
  // its mark, not any text with 예상 in it ("예상보다 −20,000" is under a confirmed amount)
  test.skip(
    !(await salary.locator('[data-testid="mark"][data-mark="est"]').count()),
    'the salary of this month is already written: nothing to put back',
  )
  await page.getByTestId('home-salary').click()
  const dlg = page.getByRole('dialog', { name: /실제 금액 넣기 · 월급/ })
  await expect(dlg).toBeVisible()
  // as before the rebuild: the source starts at 직접 입력, an empty amount is refused with the old message
  await expect(dlg.getByText('직접 입력', { exact: true })).toBeVisible()
  let posts = 0
  const count = (r: { method(): string; url(): string }) => {
    if (r.method() === 'POST' && r.url().includes('/api/income-receipts')) posts++
  }
  page.on('request', count)
  await dlg.locator('input').first().fill('')
  await dlg.getByRole('button', { name: '저장', exact: true }).click()
  await expect(dlg.getByRole('alert')).toHaveText('금액을 적어 주세요')
  expect(posts).toBe(0)
  page.off('request', count)
  await dlg.locator('input').first().fill('1234567')
  await expect(dlg.getByRole('alert')).toHaveCount(0)
  await expect(dlg.getByText('무엇이 바뀌나')).toBeVisible()
  const saved = page.waitForResponse(
    (r) => r.request().method() === 'POST' && r.url().includes('/api/income-receipts'),
  )
  await dlg.getByRole('button', { name: '저장', exact: true }).click()
  expect((await saved).ok()).toBe(true)
  await expect(dlg).toBeHidden()
  await expect(salary).toContainText('₩1,234,567')
  await expect(salary.getByText('확인됨')).toBeVisible()
  // back to 예상
  await page.getByTestId('home-salary').click()
  const gone = page.waitForResponse(
    (r) => r.request().method() === 'DELETE' && r.url().includes('/api/income-receipts'),
  )
  // the salary's revert reads 아직 안 들어옴, as before the rebuild
  await page.getByRole('dialog').getByRole('button', { name: '아직 안 들어옴' }).click()
  expect((await gone).ok()).toBe(true)
  await expect(salary.getByText('예상')).toBeVisible()
})

test('기록 추가: a check item is saved, edited away with the question; an event takes a month range as before', async ({
  page,
}) => {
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
  await page.getByRole('tab', { name: /^확인 항목/ }).click()
  const row = page.getByRole('listitem').filter({ hasText: `${MARK} check` })
  await expect(row).toBeVisible()
  // done on, from the server
  await row.getByRole('switch').click()
  await expect(row.getByRole('switch')).toHaveAttribute('aria-checked', 'true')
  await row.getByRole('button', { name: `${MARK} check 수정` }).click()
  await page
    .getByRole('dialog', { name: '확인 항목 수정' })
    .getByRole('button', { name: '삭제' })
    .click()
  await page
    .getByRole('dialog', { name: /삭제할까요/ })
    .getByRole('button', { name: '삭제' })
    .click()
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
  const ev = (st.events as { id: string; title: string; when: string }[]).find(
    (e) => e.title === `${MARK} event`,
  )
  expect(ev?.when).toBe('2027-01~02')
  const del = await page.request.delete(`/api/events/${ev!.id}`, {
    headers: { origin: new URL(page.url()).origin },
  })
  expect(del.ok()).toBe(true)
})

test('phone (390): no horizontal scroll, two tiles per line, the number opens as a bottom sheet', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  const o = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
  }))
  expect(o.sw).toBeLessThanOrEqual(o.cw)
  // titles break between words, never inside one ("나누 / 기")
  expect(
    await page
      .locator('main section h2')
      .first()
      .evaluate((e) => getComputedStyle(e).wordBreak),
  ).toBe('keep-all')
  // spec 022: the kit's stat tiles go two to a line on a phone (the design's phone board; one per line before)
  const boxes = await Promise.all(
    (['inc', 'send', 'out'] as const).map((k) => kpi(page, k).boundingBox()),
  )
  expect(Math.round(boxes[1]!.y)).toBe(Math.round(boxes[0]!.y))
  expect(boxes[1]!.x).toBeGreaterThan(boxes[0]!.x + boxes[0]!.width - 1)
  expect(boxes[2]!.y).toBeGreaterThan(boxes[0]!.y + boxes[0]!.height - 1)
  expect(boxes[1]!.x + boxes[1]!.width).toBeLessThanOrEqual(390)
  await kpi(page, 'rest').click() // the tile is the link (aria-label '… · 자세히')
  await expect(page.locator('aside[data-testid="fpanel"][data-sheet]')).toBeVisible()
  await page.locator('[data-testid="sheetbg"]').click({ position: { x: 20, y: 20 } })
  await expect(page.locator('aside[data-testid="fpanel"][data-sheet]')).toHaveCount(0)
})
