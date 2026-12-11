// spec 027 R-3 (0.2.1): the tag colour of an account and an outgo card — picked in their editors, drawn on the flow map
// (the icon tile and the top edge) and on the phone's cards, cleared with 기본; an outgo card draws its own icon; a row in
// the old shape, saved unchanged in its editor, keeps every value (AGENTS.md input parity). Rows made here are removed in
// `finally`.
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

import { MARK as RUN } from './helpers'
import { lump } from './spending-helpers'

const MARK = `${RUN}-tag`
type Row = { id: string; name: string } & Record<string, unknown>
type State = { accounts: Row[]; outgoCards: Row[] }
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
/** An account sending nothing would not be on the map: a regular transfer out of it puts it there. */
async function mappedAccount(
  request: APIRequestContext,
  name: string,
  extra: Record<string, unknown> = {},
) {
  const a = await api(request, 'POST', '/api/accounts', {
    name,
    role: '',
    inflow: '',
    outflow: '',
    ...extra,
  })
  expect(a.status, 'POST account').toBe(201)
  const id = (a.json as Row).id
  const st = (await api(request, 'GET', '/api/state')).json as {
    settings: { payAccountId: string }
  }
  const ym = new Date().toLocaleString('sv', { timeZone: 'Asia/Seoul' }).slice(0, 7)
  const tr = await api(request, 'POST', '/api/transfers', {
    name: `${name}-out`,
    fromAccountId: id,
    toAccountId: st.settings.payAccountId,
    amount: 1000,
    day: 1,
    fromYm: ym,
    stopYm: null,
    shift: 'none',
    note: '',
  })
  expect(tr.status, 'POST transfer').toBe(201)
  return id
}

test('(spec 027 R-3) an account’s tag colour: picked in its dialog, on the map’s card and the phone’s, cleared with 기본', async ({
  page,
  request,
}) => {
  const name = `${MARK}-acc`
  const id = await mappedAccount(request, name)
  try {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/flow?tab=accounts')
    await page.getByTestId(`edit-${id}`).click()
    const d = page.getByTestId('account-dialog')
    await d.getByTestId('tag-color').getByRole('radio', { name: '하늘' }).click()
    await d.getByTestId('ac-next').click()
    await d.getByTestId('ac-save').click()
    await expect(d).toBeHidden()
    await expect
      .poll(async () => (await state(request)).accounts.find((a) => a.id === id)?.color)
      .toBe('sky')
    await page.goto('/flow')
    const c = node(page, `ac:${id}`)
    await expect(c.locator('[data-tag-edge]')).toHaveClass(/bg-tag-sky/)
    await expect(c.locator('[data-node-icon]')).toHaveClass(/bg-tag-sky-soft/)
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(
      page.getByTestId('flow-mini').locator(`[data-node="ac:${id}"] [data-tag-edge]`).first(),
    ).toHaveClass(/bg-tag-sky/)
    // 기본: no colour, the card as before
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/flow?tab=accounts')
    await page.getByTestId(`edit-${id}`).click()
    await d.getByTestId('tag-color').getByRole('radio', { name: '기본 (색 없음)' }).click()
    await d.getByTestId('ac-next').click()
    await d.getByTestId('ac-save').click()
    await expect(d).toBeHidden()
    await expect
      .poll(async () => (await state(request)).accounts.find((a) => a.id === id)?.color ?? null)
      .toBeNull()
    await page.goto('/flow')
    await expect(node(page, `ac:${id}`).locator('[data-tag-edge]')).toHaveCount(0)
  } finally {
    await api(request, 'DELETE', `/api/accounts/${id}`)
  }
})

test('(spec 027 R-3) an outgo card draws its own icon and tag colour; saved unchanged in its editor, its icon and colour stay', async ({
  page,
  request,
}) => {
  // a card is on the map while it holds something: a one-off spending from the salary in this month
  const spr = await api(request, 'POST', '/api/spendings', lump(`${MARK}-oc-sp`, 5000, 'salary'))
  expect(spr.status, 'POST spending').toBe(201)
  const spId = (spr.json as Row).id
  let id = ''
  try {
    const oc = await api(request, 'POST', '/api/outgo-cards', {
      kind: 'general',
      name: `${MARK}-oc`,
      icon: 'gift',
      color: 'plum',
      sourceIncome: 'salary',
      items: [{ type: 'spending', id: spId }],
    })
    expect(oc.status, 'POST outgo card').toBe(201)
    id = (oc.json as Row).id
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/flow')
    const c = node(page, `oc:${id}`)
    await expect(c.locator('[data-tag-edge]')).toHaveClass(/bg-tag-plum/)
    await expect(c.locator('[data-node-icon]')).toHaveClass(/bg-tag-plum-soft/)
    await c.click()
    await page.getByTestId('flow-box').getByTestId('edit-outgo').click()
    const e = page.getByRole('dialog').last()
    await e.getByRole('button', { name: '저장', exact: true }).click()
    await expect(e).toBeHidden()
    const row = (await state(request)).outgoCards.find((x) => x.id === id)!
    expect([row.icon, row.color, row.name]).toEqual(['gift', 'plum', `${MARK}-oc`])
  } finally {
    if (id) await api(request, 'DELETE', `/api/outgo-cards/${id}`)
    await api(request, 'DELETE', `/api/spendings/${spId}`)
  }
})

test('(spec 027 R-3, input parity) an account in the old shape (an icon, no colour) saved unchanged keeps its icon and gets no colour', async ({
  page,
  request,
}) => {
  const id = await mappedAccount(request, `${MARK}-old`, { icon: 'piggy' })
  try {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/flow?tab=accounts')
    await page.getByTestId(`edit-${id}`).click()
    const d = page.getByTestId('account-dialog')
    await d.getByTestId('ac-next').click()
    await d.getByTestId('ac-save').click()
    await expect(d).toBeHidden()
    const a = (await state(request)).accounts.find((x) => x.id === id)!
    expect([a.icon, a.color ?? null, a.name]).toEqual(['piggy', null, `${MARK}-old`])
  } finally {
    await api(request, 'DELETE', `/api/accounts/${id}`)
  }
})
