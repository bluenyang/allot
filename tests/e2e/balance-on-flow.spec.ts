// spec 026 (0.2.1): the flow map knows each account's balance at the month's end. A balance record may be below zero
// (R-1); a card whose balance at the month's end is below zero has the deep warning and a 잔액 row (R-2, R-3), the
// short month alone stays the plain warning (R-4), and the box's month-end line is the card's number (R-5).
// Every row made here is removed in `finally` (the balance records by id, the account with its transfer).
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

import { MARK as RUN, fillDate, fld, saveSheet, sheet } from './helpers'
import { lump, withSpendings } from './spending-helpers'

const MARK = `${RUN}-bal`
type Bal = { id: string; accountId: string; date: string; amount: number; note?: string }
type State = {
  settings: { payAccountId: string | null }
  accounts: { id: string; name: string }[]
  balances: Bal[]
}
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
const state = async (request: APIRequestContext) =>
  (await api(request, 'GET', '/api/state')).json as State
const thisYm = () => new Date().toLocaleString('sv', { timeZone: 'Asia/Seoul' }).slice(0, 7)
const lastDay = (ym: string) => {
  const d = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate()
  return `${ym}-${String(d).padStart(2, '0')}`
}
const node = (page: Page, key: string) =>
  page.locator(`[data-testid=flow-map] [data-node="${key}"]`)
const rowsOf = (card: ReturnType<typeof node>) => card.locator('[id$="-r"] > span')
async function payId(request: APIRequestContext) {
  const id = (await state(request)).settings.payAccountId
  if (!id) throw new Error('the test account has no pay account')
  return id
}
/** A balance record made through the API for the check, always deleted again. */
async function withBalance(
  request: APIRequestContext,
  body: { accountId: string; date: string; amount: number },
  run: () => Promise<void>,
) {
  const r = await api(request, 'POST', '/api/balances', { ...body, deposit: null, note: MARK })
  expect(r.status, 'POST balance').toBe(201)
  try {
    await run()
  } finally {
    await api(request, 'DELETE', `/api/balances/${(r.json as Bal).id}`)
  }
}
async function openFlow(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/flow')
  await expect(page.getByTestId('flow')).toBeVisible()
}
async function rowsInside(card: ReturnType<typeof node>) {
  const cb = (await card.boundingBox())!
  for (const r of await rowsOf(card).all()) {
    const rb = (await r.boundingBox())!
    expect(rb.y + rb.height, `${await r.innerText()} inside the card`).toBeLessThanOrEqual(
      cb.y + cb.height,
    )
  }
}

test('(spec 026 R-1) the balance dialog saves a balance below zero and one above, and reads each back', async ({
  page,
  request,
}) => {
  const pay = await payId(request)
  const before = new Set((await state(request)).balances.map((b) => b.id))
  const mine: string[] = []
  const date = `${thisYm()}-01`
  try {
    await openFlow(page)
    await node(page, `ac:${pay}`).click()
    await page.getByTestId('flow-box').getByRole('button', { name: '통장 보기' }).click()
    const name = (await state(request)).accounts.find((a) => a.id === pay)!.name
    const acc = sheet(page, name)
    await expect(acc).toBeVisible()
    for (const [typed, want] of [
      ['-150,000', -150_000],
      ['250000', 250_000],
    ] as const) {
      await acc.getByTestId('add-balance').click()
      const d = sheet(page, '잔액 기록 추가')
      await fillDate(fld(d, '날짜'), date)
      await d.getByRole('textbox', { name: /^잔액/ }).fill(typed)
      await saveSheet(page, '잔액 기록 추가')
      const made = (await state(request)).balances.filter((b) => !before.has(b.id))
      for (const b of made) {
        before.add(b.id)
        mine.push(b.id)
      }
      expect(
        made.map((b) => b.amount),
        `${typed} is stored`,
      ).toContain(want)
    }
    await expect(acc.getByTestId('balance-table')).toContainText('−₩150,000')
    await expect(acc.getByTestId('balance-table')).toContainText('₩250,000')
  } finally {
    for (const id of mine) await api(request, 'DELETE', `/api/balances/${id}`)
  }
})

test('(spec 026 R-3, R-5) a balance below zero at the month’s end: 잔액 in red with 경고 beside it, every row inside the plain card; the box says the same number', async ({
  page,
  request,
}) => {
  const pay = await payId(request)
  await withBalance(
    request,
    { accountId: pay, date: lastDay(thisYm()), amount: -900_000_000 },
    async () => {
      await openFlow(page)
      const c = node(page, `ac:${pay}`)
      // the user's mock (2026-12-10): the card keeps its plain look; the badge and the red say it
      await expect(c).not.toHaveClass(/border-warn|bg-warn-soft/)
      const bal = c.locator('[data-row="잔액"]')
      await expect(bal).toHaveText(/^잔액\s*경고\s*−₩900,000,000$/)
      await expect(bal.locator('b')).toHaveClass(/text-danger/)
      await expect(bal.locator('[data-badge]')).toHaveClass(/bg-danger-soft/)
      await expect(rowsOf(c)).toHaveText([/^들어옴/, /^이체/, /^나감/, /^이달 증감/, /^잔액/])
      await rowsInside(c)
      await expect(c).toHaveAccessibleDescription(/잔액 경고 −₩900,000,000/)
      await c.click()
      await expect(page.getByTestId('box-foot')).toContainText('−₩900,000,000')
    },
  )
})

test('(spec 026 R-2) an account with no balance record counts from 0: a month that sends out more than comes in reads 잔액 경고', async ({
  page,
  request,
}) => {
  const pay = await payId(request)
  const a = await api(request, 'POST', '/api/accounts', {
    name: `${MARK}-none`,
    role: '',
    inflow: '',
    outflow: '',
  })
  expect(a.status, 'POST account').toBe(201)
  const id = (a.json as { id: string }).id
  try {
    const tr = await api(request, 'POST', '/api/transfers', {
      name: `${MARK}-out`,
      fromAccountId: id,
      toAccountId: pay,
      amount: 500_000,
      day: 1,
      fromYm: thisYm(),
      stopYm: null,
      shift: 'none',
      note: '',
    })
    expect(tr.status, 'POST transfer').toBe(201)
    await openFlow(page)
    const c = node(page, `ac:${id}`)
    await expect(c.locator('[data-row="잔액"]')).toHaveText(/^잔액\s*경고\s*−₩500,000$/)
  } finally {
    await api(request, 'DELETE', `/api/accounts/${id}`)
  }
})

test('(spec 026 R-4) a short month whose balance holds: 남음 says 주의, 잔액 has no badge, the card keeps its plain look', async ({
  page,
  request,
}) => {
  const pay = await payId(request)
  await withBalance(
    request,
    { accountId: pay, date: lastDay(thisYm()), amount: 900_000_000 },
    async () => {
      await withSpendings(request, [lump(`${MARK}-short`, 900_000_000, 'salary')], async () => {
        await openFlow(page)
        const c = node(page, `ac:${pay}`)
        await expect(c).not.toHaveClass(/border-warn|bg-warn-soft/)
        const left = c.locator('[data-row="이달 증감"]')
        await expect(left).toHaveText(/^이달 증감\s*주의\s*−₩/)
        await expect(left.locator('[data-badge]')).toHaveClass(/bg-warn-soft/)
        await expect(c.locator('[data-row="잔액"] [data-badge]')).toHaveCount(0)
        await expect(c.locator('[data-row="잔액"] b')).not.toHaveClass(/text-danger/)
      })
    },
  )
})

test('(spec 026 R-3) on a phone the account’s head card says 경고 before its amount when its balance is below zero', async ({
  page,
  request,
}) => {
  const pay = await payId(request)
  await withBalance(
    request,
    { accountId: pay, date: lastDay(thisYm()), amount: -900_000_000 },
    async () => {
      await page.setViewportSize({ width: 390, height: 844 })
      await page.goto('/flow')
      await expect(page.getByTestId('flow')).toBeVisible()
      const head = page.getByTestId('flow-mini').locator(`button[data-node="ac:${pay}"]`).first()
      await expect(head.locator('[data-badge]')).toHaveText('경고')
      await expect(head.locator('[data-badge]')).toHaveClass(/bg-danger-soft/)
    },
  )
})
