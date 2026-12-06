// What the user asked back after the rebuild (spec 022 "keep every feature the design does not draw"; the user, 2026-12-06:
// "살려"): the shell's search (spec 013 S-19), the notification bell (S-20, spec 016), the footer and the API-docs link
// (S-21), the failed-save banner, and the foreign-currency date hint of the two editors (spec 020 R-8). Rows made here
// carry the run mark and are removed in `finally`. It writes rows, so it runs only on the throwaway test server (:15174)
// or the hot-reload dev server in front of it (:15183), never the staging stack the user uses.
import { expect, test, type APIRequestContext, type Locator } from '@playwright/test'

import { MARK as RUN, sheet } from './helpers'

const ALLOWED = ['http://127.0.0.1:15174', 'http://localhost:15183', 'http://127.0.0.1:15183']
if (!ALLOWED.includes(process.env.BASE ?? ''))
  throw new Error(
    `shell-restored.spec runs only against ${ALLOWED.join(' or ')} (BASE=${process.env.BASE ?? 'unset'})`,
  )

const MARK = `${RUN}-sh`

async function api(
  request: APIRequestContext,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  data?: unknown,
) {
  const base = test.info().project.use.baseURL!
  const r = await request.fetch(path, { method, data, headers: { origin: base } })
  const text = await r.text()
  return { status: r.status(), json: text ? (JSON.parse(text) as unknown) : null }
}
const sub = (name: string, nextDate: string) => ({
  name,
  category: 'tool',
  plan: 'p',
  amount: 7_000,
  currency: 'KRW',
  vat: 0,
  cycle: 'monthly',
  status: 'active',
  nextDate,
  path: 'direct',
  verified: false,
})

/** Hover a 도움말 button until the app's one drawn bubble shows (it hides on a scroll). */
async function tipText(tip: Locator) {
  const bubble = tip.page().getByRole('tooltip')
  await expect(async () => {
    await tip.hover()
    await expect(bubble).toBeVisible({ timeout: 500 })
  }).toPass()
  return bubble.innerText()
}

test('(spec 020 R-8) a foreign-currency charge says its date is the time zone of the screen, in the date label’s ? help: 구독 and 지출', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  // 구독: step 2 has the next-date field; the help shows only for a foreign currency
  await page.goto('/spend/subs')
  await page.getByRole('button', { name: '구독 추가' }).click()
  const s = sheet(page, '구독 추가')
  await s.getByLabel('서비스 이름').fill(`${MARK}-fx`)
  await s.getByRole('button', { name: '다음' }).click()
  await expect(s.getByTestId('foreign-date')).toHaveCount(0)
  await s.getByRole('button', { name: 'USD', exact: true }).click()
  expect(await tipText(s.getByTestId('foreign-date'))).toContain('내 시간대')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(s).toBeHidden()
  // 지출: the 결제일 label's help gains the sentence for a foreign currency
  await page.goto('/spend/general')
  await page.getByRole('button', { name: '지출 추가', exact: true }).click()
  const e = sheet(page, '지출 추가')
  await expect(e.getByTestId('foreign-date')).toHaveCount(0)
  await e.getByRole('button', { name: 'USD', exact: true }).click()
  expect(await tipText(e.getByTestId('foreign-date'))).toContain('내 시간대')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(e).toBeHidden()
})

test('(spec 013 S-19) search: Ctrl+K opens it, a marked row is found by part of its name and Enter opens its page; the sidebar box opens it too, and a query that matches nothing says so', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const name = `${MARK}-findme`
  let id = ''
  try {
    const r = await api(request, 'POST', '/api/subscriptions', sub(name, '2031-01-15'))
    expect(r.status).toBe(201)
    id = (r.json as { id: string }).id
    await page.goto('/events')
    await expect(page.getByTestId('events')).toBeVisible()
    await page.keyboard.press('Control+k')
    const input = page.getByRole('combobox', { name: '검색어' })
    await expect(input).toBeFocused()
    await input.fill(`${MARK.slice(4)}-FINDME`) // a part of the name, in other letter case
    await expect(page.getByRole('option').filter({ hasText: name })).toHaveCount(1)
    await expect(page.getByRole('group', { name: '구독', exact: true })).toContainText(name)
    await input.press('Enter')
    await expect(input).toBeHidden()
    await expect(page).toHaveURL(/\/spend\/subs$/)
    await expect(page.getByRole('button', { name: `${name} 수정` })).toBeVisible()
    // the sidebar's box opens it too, and a query that matches nothing says so
    await page.getByRole('button', { name: '검색 열기 (Ctrl+K)' }).click()
    await input.fill(`${MARK}-nothing-like-this`)
    await expect(page.getByRole('status').filter({ hasText: '맞는 항목이 없어요' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(input).toBeHidden()
  } finally {
    if (id) await api(request, 'DELETE', `/api/subscriptions/${id}`)
  }
})
