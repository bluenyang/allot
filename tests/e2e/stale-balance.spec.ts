// spec 029 R-1, R-2, R-3, D-1 (0.2.1): the balance-record notices — an account whose last record is old, and one whose
// card bill left with no record since — in the bell; pressing one opens 흐름 with that account's balance editor, and a
// balance written today clears it. 설정 › 알림 keeps the days. Every row made here is removed in `finally`, and the
// settings are put back.
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

import { MARK as RUN, menu, saveSheet, sheet } from './helpers'

const MARK = `${RUN}-stale`
type Row = { id: string; name: string } & Record<string, unknown>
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
const todayKst = () => new Date().toLocaleString('sv', { timeZone: 'Asia/Seoul' }).slice(0, 10)
/** `todayKst()` moved by `n` calendar days */
const daysAgo = (n: number) => {
  const d = new Date(`${todayKst()}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - n)
  return d.toISOString().slice(0, 10)
}

/** An account with one balance record dated `recordDaysAgo` days back, and a card it pays when `billDaysAgo` is given. */
async function withAccount(
  request: APIRequestContext,
  name: string,
  recordDaysAgo: number,
  run: (id: string) => Promise<void>,
  billDaysAgo?: number,
) {
  const made: [string, string][] = []
  try {
    const a = await api(request, 'POST', '/api/accounts', {
      name: `${name}-acc`,
      role: '',
      inflow: '',
      outflow: '',
    })
    expect(a.status, 'POST account').toBe(201)
    const id = (a.json as Row).id
    made.unshift(['/api/accounts', id])
    const r = await api(request, 'POST', '/api/balances', {
      accountId: id,
      date: daysAgo(recordDaysAgo),
      amount: 100_000,
      deposit: null,
      note: '',
    })
    expect(r.status, 'POST balance').toBe(201)
    if (billDaysAgo !== undefined) {
      const c = await api(request, 'POST', '/api/cards', {
        name: `${name}-card`,
        last4: '',
        accountId: id,
        billingDay: Number(daysAgo(billDaysAgo).slice(8, 10)),
        note: '',
      })
      expect(c.status, 'POST card').toBe(201)
      made.unshift(['/api/cards', (c.json as Row).id])
    }
    await run(id)
  } finally {
    // the account's delete takes its balance records with it
    for (const [path, id] of made) await api(request, 'DELETE', `${path}/${id}`)
  }
}

async function openBell(page: Page) {
  await page.getByRole('button', { name: /^알림 · / }).click()
  return page.getByRole('dialog', { name: '알림' })
}

test('(spec 029 R-2) 설정 › 알림: the balance record notice days are saved and read back; a bad value cannot be saved', async ({
  page,
  request,
}) => {
  const st = (await api(request, 'GET', '/api/state')).json as { settings: Record<string, unknown> }
  const original = st.settings
  try {
    await page.goto('/settings/notify')
    const card = page.getByTestId('set-notify')
    await expect(card).toBeVisible()
    const days = card.getByTestId('set-stale-days')
    await expect(days).toHaveValue(String(original.balanceStaleDays))
    await days.fill('1.5')
    await expect(card.getByRole('alert')).toBeVisible()
    await expect(card.getByTestId('set-stale-save')).toBeDisabled()
    await days.fill('41')
    await card.getByTestId('set-stale-save').click()
    await expect(card.getByTestId('set-stale-save')).toBeDisabled()
    await expect
      .poll(
        async () =>
          ((await api(request, 'GET', '/api/state')).json as typeof st).settings.balanceStaleDays,
      )
      .toBe(41)
    await page.reload()
    await expect(page.getByTestId('set-notify').getByTestId('set-stale-days')).toHaveValue('41')
    // the menu entry is a working one now, not 준비 중
    await expect(
      page.getByTestId('section-nav').getByRole('link', { name: '알림', exact: true }),
    ).toHaveAttribute('href', '/settings/notify')
  } finally {
    await api(request, 'PUT', '/api/settings', original)
  }
})

test('(spec 029 R-1, D-1) an old balance record: a notice in the bell opens the account’s balance editor; today’s balance clears it', async ({
  page,
  request,
}) => {
  const name = `${MARK}-old`
  await withAccount(request, name, 60, async (id) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    // 흐름 opened once before, so the notice comes back to a kept page (KeepAlive)
    await page.goto('/flow')
    await expect(page.getByTestId('flow')).toBeVisible()
    // to 현황 inside the open app (no page load), so 흐름 stays kept and the notice reactivates it
    await menu(page, '현황')
    await expect(page.getByTestId('home-summary')).toBeVisible()
    const pop = await openBell(page)
    const item = pop.getByRole('button').filter({ hasText: `${name}-acc` })
    await expect(item).toContainText(`${name}-acc 잔액 기록이 60일 지났어요`)
    await expect(item).toContainText('마지막 기록')
    await item.click()
    await expect(page).toHaveURL(/\/flow$/)
    await expect(sheet(page, `${name}-acc`)).toBeVisible()
    const d = sheet(page, '잔액 기록 추가')
    await expect(d).toBeVisible()
    await d.getByRole('textbox', { name: /^잔액/ }).fill('123456')
    await saveSheet(page, '잔액 기록 추가')
    await expect
      .poll(async () =>
        ((await api(request, 'GET', '/api/state')).json as { balances: Row[] }).balances
          .filter((b) => b.accountId === id)
          .map((b) => b.date)
          .sort()
          .at(-1),
      )
      .toBe(todayKst())
    await page.keyboard.press('Escape')
    const again = await openBell(page)
    await expect(again.getByRole('button').filter({ hasText: `${name}-acc` })).toHaveCount(0)
  })
})

test('(spec 029 R-3, D-3) a card bill with no record since: the bell asks for the paying account’s balance', async ({
  page,
  request,
}) => {
  const name = `${MARK}-bill`
  // the bill six days back (room for a weekend or holiday rule), the record two weeks before it
  await withAccount(
    request,
    name,
    20,
    async () => {
      await page.goto('/')
      await expect(page.getByTestId('home-summary')).toBeVisible()
      const pop = await openBell(page)
      const item = pop.getByRole('button').filter({ hasText: `${name}-acc` })
      await expect(item).toHaveCount(1)
      await expect(item).toContainText('카드값이 나갔어요')
      await expect(item).toContainText('잔액을 적어 주세요')
      await item.click()
      await expect(sheet(page, '잔액 기록 추가')).toBeVisible()
    },
    6,
  )
})

test('(spec 029 D-1) /flow?account=<id> of an unknown id opens nothing and leaves 흐름 as it is', async ({
  page,
}) => {
  await page.goto('/flow?account=not-an-account')
  await expect(page.getByTestId('flow')).toBeVisible()
  await expect(page).toHaveURL(/\/flow$/)
  await expect(page.getByTestId('account-sheet')).toHaveCount(0)
})
