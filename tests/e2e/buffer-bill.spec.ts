// spec 027 R-1, R-2 (0.2.1): a buffer use reads as one card payment and refills on the 할부 tab; an account that will
// hold less than its cards' next bill sends a notice and its box says 다음 카드 결제 with 필요 and 있음. Every row made
// here is removed in `finally`.
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

import { MARK as RUN } from './helpers'
import { listItem, openInst, ymAdd } from './spending-helpers'

const MARK = `${RUN}-buf`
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

/** An account with a buffer, a card it pays (billed on the `billingDay`), and a buffer use bought today on that card. */
/** The box of an account, in this month's map or the next one's (whichever holds its bill), at 다음 카드 결제. */
async function openBox(page: Page, account: string) {
  const today = todayKst().slice(0, 7)
  for (const ym of [today, ymAdd(today, 1)]) {
    await page.goto(`/flow?ym=${ym}`)
    await expect(page.getByTestId('flow')).toBeVisible()
    const c = page.locator(`[data-testid=flow-map] [data-node="ac:${account}"]`)
    if (!(await c.count())) continue
    await c.click()
    return page.getByTestId('flow-box').getByTestId('next-bill')
  }
  throw new Error('the account is on the map of neither this month nor the next')
}

async function withBufferUse(
  request: APIRequestContext,
  name: string,
  billingDay: number,
  run: (ids: { account: string; card: string; spending: string }) => Promise<void>,
  record?: number,
) {
  const made: [string, string][] = []
  try {
    const a = await api(request, 'POST', '/api/accounts', {
      name: `${name}-acc`,
      role: '',
      inflow: '',
      outflow: '',
      buffer: 1_000_000,
    })
    expect(a.status, 'POST account').toBe(201)
    made.unshift(['/api/accounts', (a.json as Row).id])
    if (record !== undefined) {
      const r = await api(request, 'POST', '/api/balances', {
        accountId: (a.json as Row).id,
        date: todayKst(),
        amount: record,
        deposit: null,
        note: '',
      })
      expect(r.status, 'POST balance').toBe(201)
    }
    const c = await api(request, 'POST', '/api/cards', {
      name: `${name}-card`,
      last4: '',
      accountId: (a.json as Row).id,
      billingDay,
      note: '',
    })
    expect(c.status, 'POST card').toBe(201)
    made.unshift(['/api/cards', (c.json as Row).id])
    const today = todayKst()
    const next = ymAdd(today.slice(0, 7), 1)
    const s = await api(request, 'POST', '/api/spendings', {
      name,
      note: '',
      category: '가전',
      bought: today,
      amount: 600_000,
      currency: 'KRW',
      fxRate: null,
      fxBuffer: null,
      how: 'buffer',
      payBy: 'card',
      count: 2,
      fee: 0,
      interval: null,
      cancelled: false,
      cardId: (c.json as Row).id,
      refillFrom: `${next}-25`,
      rounds: [
        { no: 1, date: `${next}-25`, amount: 300_000, state: 'left', edited: false },
        { no: 2, date: `${ymAdd(next, 1)}-25`, amount: 300_000, state: 'left', edited: false },
      ],
    })
    expect(s.status, 'POST spending').toBe(201)
    made.unshift(['/api/spendings', (s.json as Row).id])
    await run({
      account: (a.json as Row).id,
      card: (c.json as Row).id,
      spending: (s.json as Row).id,
    })
  } finally {
    for (const [path, id] of made) await api(request, 'DELETE', `${path}/${id}`)
  }
}

test('(spec 027 R-1) the 할부 tab: a buffer use names its card payment; its rounds are 채우기 k/n on 채우는 날', async ({
  page,
  request,
}) => {
  const name = `${MARK}-tab`
  await withBufferUse(request, name, 12, async () => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/spend/inst')
    await expect(listItem(page, name)).toContainText('카드 결제')
    await expect(listItem(page, name)).toContainText('₩600,000')
    await openInst(page, name)
    const det = listItem(page, name).locator('[data-testid="spdet"]')
    await expect(det.getByRole('columnheader', { name: '채우는 날' })).toBeVisible()
    await expect(det.getByText('채우기 1/2', { exact: true })).toBeVisible()
    await expect(det).not.toContainText('이자 없는 할부')
  })
})

test('(spec 027 R-1, D-1) a cancelled buffer use with nothing refilled names no card payment, as the calendar and 현황', async ({
  page,
  request,
}) => {
  const name = `${MARK}-cancel`
  await withBufferUse(request, name, 12, async ({ spending }) => {
    const sp = (
      (await api(request, 'GET', '/api/state')).json as { spendings: Row[] }
    ).spendings.find((s) => s.id === spending)!
    const { id: _id, ...body } = sp
    expect(
      (await api(request, 'PUT', `/api/spendings/${spending}`, { ...body, cancelled: true }))
        .status,
    ).toBe(200)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/spend/inst')
    await page
      .getByRole('group', { name: '상태로 거르기' })
      .getByRole('button', { name: '전체' })
      .click()
    await expect(listItem(page, name)).toBeVisible()
    await expect(listItem(page, name)).not.toContainText('카드 결제')
  })
})

test('(spec 027 R-2) an account that will hold less than its card’s next bill: a notice, and 다음 카드 결제 in its box', async ({
  page,
  request,
}) => {
  // billed on the 1st: the buffer use's bill is the card's next bill whenever today is not the 1st
  test.skip(
    todayKst().endsWith('-01'),
    'on the 1st the card’s next bill is today, not the buffer use’s',
  )
  const name = `${MARK}-short`
  await withBufferUse(
    request,
    name,
    1,
    async ({ account }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/')
      await expect(page.getByTestId('home-summary')).toBeVisible()
      await page.getByRole('button', { name: /^알림 · / }).click()
      const pop = page.getByRole('dialog', { name: '알림' })
      await expect(pop.getByRole('button').filter({ hasText: `${name}-acc` })).toContainText(
        '카드 대금이 모자라요',
      )
      await page.keyboard.press('Escape')
      const nb = await openBox(page, account)
      await expect(nb.locator('[data-need]')).toHaveText('₩600,000')
      await expect(nb.locator('[data-have]')).toHaveText('₩100,000')
      await expect(nb.locator('[data-have]')).toHaveClass(/text-warn-ink/)
    },
    100_000,
  )
})

test('(spec 027 R-2) with no balance record: no notice; the box shows what is needed and asks for a balance', async ({
  page,
  request,
}) => {
  test.skip(
    todayKst().endsWith('-01'),
    'on the 1st the card’s next bill is today, not the buffer use’s',
  )
  const name = `${MARK}-norec`
  await withBufferUse(request, name, 1, async ({ account }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    await expect(page.getByTestId('home-summary')).toBeVisible()
    await page.getByRole('button', { name: /^알림 · / }).click()
    const pop = page.getByRole('dialog', { name: '알림' })
    await expect(pop).toBeVisible()
    await expect(pop.getByRole('button').filter({ hasText: `${name}-acc` })).toHaveCount(0)
    await page.keyboard.press('Escape')
    const nb = await openBox(page, account)
    await expect(nb.locator('[data-need]')).toHaveText('₩600,000')
    await expect(nb.locator('[data-have]')).toHaveCount(0)
    await expect(nb.locator('[data-no-record]')).toBeVisible()
  })
})
