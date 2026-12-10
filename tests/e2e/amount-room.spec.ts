// The amount field beside the currency choice (spending, subscription and plan-change editors).
import { expect, test, type APIRequestContext } from '@playwright/test'

import { MARK as RUN, choose, go, sheet } from './helpers'

const MARK = `${RUN}-room`
type Sub = { id: string; name: string }
async function api(
  request: APIRequestContext,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  data?: unknown,
) {
  const base = test.info().project.use.baseURL!
  const r = await request.fetch(path, { method, data, headers: { origin: base } })
  return { status: r.status(), json: await r.json().catch(() => null) }
}
const body = (name: string) => ({
  name,
  category: 'tool',
  plan: 'p',
  amount: 1000,
  currency: 'KRW',
  vat: 0,
  cycle: 'monthly',
  status: 'active',
  nextDate: '2031-01-15',
  path: 'direct',
  verified: false,
})
test.afterEach(async ({ request }) => {
  const st = (await api(request, 'GET', '/api/state')).json as { subscriptions: Sub[] }
  for (const s of st.subscriptions.filter((x) => x.name.startsWith(MARK)))
    await api(request, 'DELETE', `/api/subscriptions/${s.id}`)
})

// the user, 2026-12-10: "지출 추가하는데 금액 란이 없는데?" — the currency choice took the whole row in a dialog and the
// amount field beside it had no width. Every editor with that row: 지출 추가, 구독 추가, 플랜 전환 예약.
test('the amount field beside the currency choice has room to type in: 지출 추가, 구독 추가, 플랜 전환 예약', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const roomy = async (
    s: ReturnType<typeof sheet>,
    amount: string,
    currency: string,
    min = 160,
  ) => {
    const box = (await s.locator(amount).boundingBox())!
    expect(box.width, `${amount} is wide enough to type in`).toBeGreaterThan(min)
    const seg = s.getByRole('group', { name: currency })
    for (const b of await seg.getByRole('button').all())
      expect(
        await b.evaluate((el) => el.scrollWidth <= el.clientWidth),
        `${await b.innerText()} is not cut`,
      ).toBe(true)
    for (const b of await seg.getByRole('button').all())
      expect(
        await b.evaluate((el) => {
          const r = document.createRange()
          r.selectNodeContents(el)
          return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size
        }),
        `${await b.innerText()} stays on one line`,
      ).toBe(1)
    const sb = (await seg.boundingBox())!
    expect(sb.x + sb.width, 'the choice ends before the amount').toBeLessThanOrEqual(box.x)
  }
  await page.goto('/spend/general')
  await page.getByRole('button', { name: '지출 추가', exact: true }).click()
  const sp = sheet(page, '지출 추가')
  await expect(sp).toBeVisible()
  await roomy(sp, '#sp-amount', '통화')
  await sp.locator('#sp-amount').fill('12,000')
  await expect(sp.locator('#sp-amount')).toHaveValue('12,000')
  await page.keyboard.press('Escape')
  await expect(sp).toBeHidden()

  await go(page, 'subs', '목록')
  await page.getByRole('button', { name: '구독 추가' }).click()
  const su = sheet(page, '구독 추가')
  await su.getByLabel('서비스 이름').fill(MARK)
  await su.getByRole('button', { name: '다음' }).click()
  await roomy(su, '#e-amount', '통화')
  await page.keyboard.press('Escape')
  await expect(su).toBeHidden()

  const sub = (await api(request, 'POST', '/api/subscriptions', body(MARK))).json as Sub
  await go(page, 'subs', '변경 일정')
  await page.getByRole('main').getByRole('button', { name: '플랜 전환 예약' }).click()
  const ch = sheet(page, '플랜 전환 예약')
  await choose(ch.getByLabel('대상 구독'), { label: sub.name })
  await ch.getByRole('button', { name: '다음' }).click()
  await roomy(ch, '#c-amt', '통화')
  // a phone: the sheet is narrower, the row still holds both
  await page.setViewportSize({ width: 390, height: 844 })
  await roomy(ch, '#c-amt', '통화', 120)
})
