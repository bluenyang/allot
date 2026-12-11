// spec 027 R-4 (0.2.1): link or make an account from a card that has none — the account the salary comes into, a card's
// paying account — and a spending paid by card with no card opens in its editor. Every row made here is removed and the
// settings put back in `finally`.
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

import { MARK as RUN } from './helpers'
import { lump } from './spending-helpers'

const MARK = `${RUN}-link`
type Row = { id: string; name: string } & Record<string, unknown>
type State = {
  settings: Record<string, unknown> & { payAccountId: string | null }
  accounts: Row[]
  cards: (Row & { accountId: string | null })[]
  targets: (Row & { accountId: string | null })[]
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
const node = (page: Page, key: string) =>
  page.locator(`[data-testid=flow-map] [data-node="${key}"]`)
const box = (page: Page) => page.getByTestId('flow-box')
const pick = (page: Page) => page.getByTestId('pick-account')
async function account(request: APIRequestContext, name: string) {
  const r = await api(request, 'POST', '/api/accounts', { name, role: '', inflow: '', outflow: '' })
  expect(r.status, `POST account ${name}`).toBe(201)
  return (r.json as Row).id
}
/** Run with no account set for the salary; the settings go back as they were. */
async function withoutPayAccount(request: APIRequestContext, run: () => Promise<void>) {
  const before = (await state(request)).settings
  const r = await api(request, 'PUT', '/api/settings', { ...before, payAccountId: null })
  expect(r.status, 'PUT settings').toBe(200)
  try {
    await run()
  } finally {
    await api(request, 'PUT', '/api/settings', {
      ...(await state(request)).settings,
      payAccountId: before.payAccountId,
    })
  }
}
async function openFlow(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/flow')
  await expect(page.getByTestId('flow')).toBeVisible()
}

test('(spec 027 R-4) with no pay account the card reads 급여 통장 · 미지정, dashed; 통장 연결 makes a picked account the pay account', async ({
  page,
  request,
}) => {
  const id = await account(request, `${MARK}-pay`)
  try {
    await withoutPayAccount(request, async () => {
      await openFlow(page)
      const c = node(page, 'ac:')
      await expect(c).toContainText('급여 통장 · 미지정')
      await expect(c).toHaveClass(/border-dashed/)
      await c.click()
      await box(page).getByTestId('link-pay').click()
      await pick(page)
        .getByRole('radio', { name: new RegExp(`^${MARK}-pay`) })
        .click()
      await pick(page).getByRole('button', { name: '연결', exact: true }).click()
      await expect(pick(page)).toBeHidden()
      await expect.poll(async () => (await state(request)).settings.payAccountId).toBe(id)
      await expect(node(page, `ac:${id}`)).toContainText(`${MARK}-pay`)
    })
  } finally {
    await api(request, 'DELETE', `/api/accounts/${id}`)
  }
})

test('(spec 027 R-4, D-4) 통장 연결 → + 새 통장: the account made is the pay account as soon as it is saved', async ({
  page,
  request,
}) => {
  let id: string | undefined
  try {
    await withoutPayAccount(request, async () => {
      await openFlow(page)
      await node(page, 'ac:').click()
      await box(page).getByTestId('link-pay').click()
      await pick(page).getByTestId('pick-new-account').click()
      const d = page.getByTestId('account-dialog')
      await d.getByTestId('ac-name').fill(`${MARK}-new`)
      await d.getByTestId('ac-next').click()
      await d.getByTestId('ac-save').click()
      await expect(d).toBeHidden()
      await expect
        .poll(async () => {
          const s = await state(request)
          id = s.accounts.find((a) => a.name === `${MARK}-new`)?.id
          return !!id && s.settings.payAccountId === id
        })
        .toBe(true)
    })
  } finally {
    if (id) await api(request, 'DELETE', `/api/accounts/${id}`)
  }
})

test('(spec 027 R-4) picking an account a target sends to as the pay account warns that the target loses its link', async ({
  page,
  request,
}) => {
  const id = await account(request, `${MARK}-sent`)
  const tg = await api(request, 'POST', '/api/targets', {
    name: `${MARK}-tg`,
    kind: 'fixed',
    accountId: id,
  })
  expect(tg.status, 'POST target').toBe(201)
  try {
    await withoutPayAccount(request, async () => {
      await openFlow(page)
      await node(page, 'ac:').click()
      await box(page).getByTestId('link-pay').click()
      await pick(page)
        .getByRole('radio', { name: new RegExp(`^${MARK}-sent`) })
        .click()
      await expect(pick(page).getByTestId('pick-warn')).toContainText(`${MARK}-tg`)
      await pick(page).getByRole('button', { name: '취소', exact: true }).click()
      await expect(pick(page)).toBeHidden()
      expect((await state(request)).settings.payAccountId).toBeNull()
    })
  } finally {
    await api(request, 'DELETE', `/api/targets/${(tg.json as Row).id}`)
    await api(request, 'DELETE', `/api/accounts/${id}`)
  }
})

test('(spec 027 R-4) a spending paid with a card that has no paying account: 결제 통장 정하기 sets the card’s; with no card, 카드 고르기 opens the spending', async ({
  page,
  request,
}) => {
  const id = await account(request, `${MARK}-cardpay`)
  const card = await api(request, 'POST', '/api/cards', {
    name: `${MARK}-card`,
    last4: '',
    accountId: null,
    billingDay: 15,
    note: '',
  })
  expect(card.status, 'POST card').toBe(201)
  const cardId = (card.json as Row).id
  const made: string[] = []
  try {
    for (const body of [
      { ...lump(`${MARK}-with-card`, 12_000, 'card'), cardId },
      { ...lump(`${MARK}-no-card`, 13_000, 'card'), cardId: null },
    ]) {
      const r = await api(request, 'POST', '/api/spendings', body)
      expect(r.status, `POST spending ${body.name}`).toBe(201)
      made.push((r.json as Row).id)
    }
    await openFlow(page)
    const pay = (await state(request)).settings.payAccountId ?? ''
    await node(page, `spend:${pay}`).click()
    const actions = box(page).getByTestId('unpaid-actions')
    await actions.locator(`[data-card="${cardId}"]`).click()
    await pick(page)
      .getByRole('radio', { name: new RegExp(`^${MARK}-cardpay`) })
      .click()
    await pick(page).getByRole('button', { name: '연결', exact: true }).click()
    await expect(pick(page)).toBeHidden()
    await expect
      .poll(async () => (await state(request)).cards.find((c) => c.id === cardId)?.accountId)
      .toBe(id)
    // the spending with no card at all: its editor, on the spending page
    await node(page, `spend:${pay}`).click()
    await box(page).getByTestId('unpaid-actions').locator(`[data-spending="${made[1]}"]`).click()
    await expect(page).toHaveURL(/\/spend\/general$/)
    await expect(page.getByRole('dialog', { name: /지출 수정/ })).toBeVisible()
  } finally {
    for (const s of made) await api(request, 'DELETE', `/api/spendings/${s}`)
    await api(request, 'DELETE', `/api/cards/${cardId}`)
    await api(request, 'DELETE', `/api/accounts/${id}`)
  }
})
