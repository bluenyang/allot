// What the user asked back after the rebuild (spec 022 "keep every feature the design does not draw"; the user, 2026-12-06:
// "살려"): the shell's search (spec 013 S-19), the notification bell (S-20, spec 016), the footer and the API-docs link
// (S-21), the failed-save banner, and the foreign-currency date hint of the two editors (spec 020 R-8). Rows made here
// carry the run mark and are removed in `finally`. It writes rows, so it runs only on the throwaway test server (:15174)
// or the hot-reload dev server in front of it (:15183), never the staging stack the user uses.
import {
  expect,
  request as pwRequest,
  test,
  type APIRequestContext,
  type Locator,
} from '@playwright/test'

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
const kst = () => new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10)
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

const dayAdd = (iso: string, n: number) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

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

test('(spec 013 S-20) notifications: the bell lists a payment due within 3 days; it opens its page; 모두 읽음 marks it read', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const name = `${MARK}-bell`
  let id = ''
  let before: string[] = []
  try {
    const r = await api(request, 'POST', '/api/subscriptions', sub(name, dayAdd(kst(), 2)))
    expect(r.status).toBe(201)
    id = (r.json as { id: string }).id
    before = ((await api(request, 'GET', '/api/notices/marks')).json as { read: string[] }).read
    await page.goto('/')
    await expect(page.getByTestId('home-summary')).toBeVisible()
    const bell = page.getByRole('button', { name: /^알림 · 읽지 않음 \d+건$/ })
    await bell.click()
    const pop = page.getByRole('dialog', { name: '알림' })
    const row = pop.getByRole('button').filter({ hasText: `${name} 결제 D-2` })
    await expect(row).toHaveCount(1)
    await expect(row).toContainText('₩7,000')
    await expect(row.getByRole('img', { name: '읽지 않음' })).toHaveCount(1)
    await pop
      .getByRole('group', { name: '알림 종류' })
      .getByRole('button', { name: '결제' })
      .click()
    await expect(row).toHaveCount(1)
    await pop.getByRole('button', { name: '모두 읽음' }).click()
    await expect(row.getByRole('img', { name: '읽지 않음' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: '알림 · 읽지 않음 0건' })).toBeVisible()
    await row.click()
    await expect(pop).toBeHidden()
    await expect(page).toHaveURL(/\/spend\/subs/)
  } finally {
    if (id) await api(request, 'DELETE', `/api/subscriptions/${id}`)
    // the marks this run added go again (the account's, shared with every browser)
    const now = ((await api(request, 'GET', '/api/notices/marks')).json as { read: string[] }).read
    const added = now.filter((m) => !before.includes(m))
    if (added.length) await api(request, 'POST', '/api/notices/marks', { read: { drop: added } })
  }
})

test('(spec 013 S-21) footer: the version and the project links are on every screen, 더보기 has API 문서; /api/docs answers a signed-in user with the routes and the MCP tools and refuses without a session', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const foot = page.getByTestId('foot-bar')
  await expect(foot).toContainText(/Allot\s*v\d+\.\d+\.\d+/)
  const href = async (name: string) => foot.getByRole('link', { name }).getAttribute('href')
  expect(await href('GitHub')).toBe('https://github.com/bluenyang/allot')
  expect(await href('변경 기록')).toBe('https://github.com/bluenyang/allot/releases')
  expect(await href('문제 신고')).toBe('https://github.com/bluenyang/allot/issues')
  expect(await href('API 문서')).toBe('/api/docs')
  // a phone: the footer is under the page, the 더보기 sheet has the API 문서 row
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(foot.getByRole('link', { name: 'API 문서' })).toBeVisible()
  await page.getByRole('button', { name: '더보기' }).click()
  await expect(
    page.getByRole('dialog', { name: '더보기' }).getByRole('link', { name: 'API 문서' }),
  ).toHaveAttribute('href', '/api/docs')
  // the page itself
  const r = await request.get('/api/docs')
  expect(r.status()).toBe(200)
  expect(r.headers()['content-type']).toContain('text/html')
  expect(r.headers()['cache-control']).toContain('no-store')
  const html = await r.text()
  for (const x of ['/api/state', 'get_budget', 'list_notifications', 'propose_changes'])
    expect(html, x).toContain(x)
  const base = test.info().project.use.baseURL!
  const anon = await pwRequest.newContext({
    baseURL: base,
    storageState: { cookies: [], origins: [] },
  })
  try {
    const a = await anon.get('/api/docs')
    expect(a.status()).toBe(401)
    expect(await a.text()).not.toContain('get_budget')
  } finally {
    await anon.dispose()
  }
})

test('(spec 022) a failed save is explained: the screen goes back to the saved value and a banner says why until it is closed', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await expect(page.getByTestId('home-summary')).toBeVisible()
  // the server refuses the save of the preferences (the shell's theme switch)
  await page.route('**/api/preferences', (r) =>
    r.request().method() === 'PUT'
      ? r.fulfill({ status: 500, json: { error: '저장하지 못했어요 (E2E)' } })
      : r.continue(),
  )
  const modes = page.getByRole('complementary').getByRole('radio')
  const on = await modes.evaluateAll((e) => e.findIndex((x) => x.ariaChecked === 'true'))
  await modes.nth(on === 0 ? 1 : 0).click()
  const banner = page.getByTestId('save-error')
  await expect(banner).toContainText('저장하지 못했어요 (E2E)')
  await expect(banner).toHaveAttribute('role', 'alert')
  // the switch is back on the saved mode
  await expect(modes.nth(on)).toHaveAttribute('aria-checked', 'true')
  await banner.getByRole('button', { name: '닫기' }).click()
  await expect(banner).toHaveCount(0)
})
