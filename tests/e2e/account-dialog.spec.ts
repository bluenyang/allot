// The one account dialog (spec 023 R-2, D-3): the money flow's account editor and the Savings / Investment item editor
// merged. AGENTS.md: a reshaped input keeps every value the old controls stored — an account written in the 0.1.10 shape
// (with `group`, as the old editors and older API clients sent it) is opened from each place, saved unchanged, and every
// field reads back the same. Then the kind (use) is changed 저축 → 투자 → 기타 in the dialog and every screen follows
// (R-1, R-10). Rows made here carry the run mark and are removed in `finally`; the settings changed here are put back.
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

import { MARK as RUN } from './helpers'

// It writes rows and settings: only on the throwaway test server (:15174), never the staging stack the user uses.
const TEST_SERVER = 'http://127.0.0.1:15174'
if ((process.env.BASE ?? '') !== TEST_SERVER)
  throw new Error(
    `account-dialog.spec runs only against ${TEST_SERVER} (BASE=${process.env.BASE ?? 'unset'})`,
  )

const MARK = `${RUN}-ad`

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
type Row = Record<string, unknown> & { id: string; name: string }
type Phase = { id: string; from: string; to: string | null }
type State = { settings: Record<string, unknown>; accounts: Row[]; phases: Phase[] }
const state = async (request: APIRequestContext) =>
  (await api(request, 'GET', '/api/state')).json as State
const thisYm = () => new Date().toLocaleString('sv', { timeZone: 'Asia/Seoul' }).slice(0, 7)
const dialog = (page: Page) => page.getByTestId('account-dialog')
async function saveUnchanged(page: Page) {
  const d = dialog(page)
  await d.getByTestId('ac-next').click()
  await d.getByTestId('ac-save').click()
  await expect(d).toBeHidden()
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
})

test('(spec 023 R-2) an account in the old shape, opened from the flow and from 저축, is saved unchanged with every value', async ({
  page,
  request,
}) => {
  const st0 = await state(request)
  const ym = thisYm()
  const phase = st0.phases.find((p) => p.from <= ym && (p.to === null || p.to >= ym)) ?? null
  const plain = {
    name: `${MARK}-plain`,
    role: 'Old role words',
    inflow: 'E2E in',
    outflow: 'E2E out',
    bank: 'E2E Bank',
    last4: '0123',
    buffer: 150_000,
    goal: 5_000_000,
    annualLimit: 18_000_000,
    note: 'E2E memo',
    icon: 'card',
    group: null,
  }
  const item = {
    name: `${MARK}-item`,
    role: 'Saving role',
    inflow: '',
    outflow: '',
    bank: 'E2E Bank',
    last4: '4567',
    kind: 'E2E kind',
    rate: '연 3.4%',
    term: '2027-06까지',
    buffer: 0,
    goal: 4_000_000,
    annualLimit: null,
    group: 'saving',
    amount: 123_000,
    from: ym,
    stopFrom: null,
    afterMaturity: 'E2E after',
    note: 'E2E item memo',
    ...(phase ? { amounts: { [phase.id]: 45_000 } } : {}),
  }
  const ids: string[] = []
  try {
    if (st0.settings.savingSplit !== 'amount')
      expect(
        (await api(request, 'PUT', '/api/settings', { ...st0.settings, savingSplit: 'amount' }))
          .status,
      ).toBe(200)
    for (const body of [plain, item]) {
      const r = await api(request, 'POST', '/api/accounts', body)
      expect(r.status).toBe(201)
      ids.push(r.json.id)
    }
    const before = (await state(request)).accounts.filter((a) => ids.includes(a.id))
    expect(before.map((a) => a.use)).toEqual(['other', 'saving'])

    // the flow's 통장·카드 tab: the account's 고치기 opens the one dialog; the old 역할 text is the one-line memo
    await page.goto('/flow?tab=accounts')
    await page.getByTestId(`edit-${ids[0]}`).click()
    await expect(dialog(page).getByTestId('ac-role')).toHaveValue('Old role words')
    await expect(
      dialog(page).getByTestId('ac-use').getByRole('radio', { name: '기타' }),
    ).toHaveAttribute('aria-checked', 'true')
    await saveUnchanged(page)

    // 저축: the item's pencil opens the same dialog with its product fields
    await page.goto('/saving')
    await page.getByRole('button', { name: `${item.name} 수정` }).click()
    const d = dialog(page)
    await expect(d.getByTestId('ac-use').getByRole('radio', { name: '저축' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    await expect(d.getByTestId('bi-kind-other')).toHaveValue('E2E kind')
    await d.getByTestId('ac-next').click()
    await expect(d.getByTestId('bi-term-other')).toHaveValue('2027-06까지')
    await expect(d.getByTestId('bi-after')).toHaveValue('E2E after')
    await expect(d.getByTestId('bi-amount').locator('input')).toHaveValue('123,000')
    await d.getByTestId('ac-save').click()
    await expect(d).toBeHidden()

    const after = (await state(request)).accounts.filter((a) => ids.includes(a.id))
    expect(after).toEqual(before)
  } finally {
    for (const id of ids) await api(request, 'DELETE', `/api/accounts/${id}`)
    await api(request, 'PUT', '/api/settings', st0.settings)
  }
})

test('(spec 023 R-1, R-10) the kind changed in the dialog 저축 → 투자 → 기타: the flow, 저축 and 투자 follow', async ({
  page,
  request,
}) => {
  const st0 = await state(request)
  const name = `${MARK}-kind`
  let id = ''
  const mine = async () => (await state(request)).accounts.find((a) => a.id === id)!
  try {
    expect(
      (
        await api(request, 'PUT', '/api/settings', {
          ...st0.settings,
          savingSplit: 'amount',
          investSplit: 'ratio',
        })
      ).status,
    ).toBe(200)
    // a new account from the flow: 기타 by default
    await page.goto('/flow?tab=accounts')
    await page.getByTestId('add-account').click()
    const d = dialog(page)
    await expect(d.getByTestId('ac-use').getByRole('radio', { name: '기타' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    await d.getByTestId('ac-name').fill(name)
    await saveUnchanged(page)
    id = (await state(request)).accounts.find((a) => a.name === name)!.id
    expect((await mine()).use).toBe('other')

    // 저축: the item fields appear; the monthly amount is asked
    await page.getByTestId(`edit-${id}`).click()
    await d.getByTestId('ac-use').getByRole('radio', { name: '저축' }).click()
    await d.getByTestId('ac-next').click()
    await d.getByTestId('bi-amount').locator('input').fill('70000')
    await d.getByTestId('ac-save').click()
    await expect(d).toBeHidden()
    expect(await mine()).toMatchObject({ use: 'saving', amount: 70_000 })
    await expect(page.getByTestId(`use-${id}`)).toHaveText('저축')
    await page.goto('/saving')
    await expect(page.getByRole('button', { name: `${name} 수정` })).toBeVisible()

    // 투자 from the item's own dialog: it leaves 저축 and is in 투자
    await page.getByRole('button', { name: `${name} 수정` }).click()
    await d.getByTestId('ac-use').getByRole('radio', { name: '투자' }).click()
    await d.getByTestId('ac-next').click()
    await d.getByTestId('bi-pct').locator('input').fill('10')
    await d.getByTestId('ac-save').click()
    await expect(d).toBeHidden()
    expect(await mine()).toMatchObject({ use: 'invest', ratio: 0.1 })
    await expect(page.getByRole('button', { name: `${name} 수정` })).toHaveCount(0)
    await page.goto('/invest')
    await expect(page.getByRole('button', { name: `${name} 수정` })).toBeVisible()

    // 기타: the dialog says the item amounts go; the account leaves both menus and is 기타 in the flow
    await page.getByRole('button', { name: `${name} 수정` }).click()
    await d.getByTestId('ac-use').getByRole('radio', { name: '기타' }).click()
    await expect(d.getByTestId('ac-leaves')).toBeVisible()
    await saveUnchanged(page)
    expect(await mine()).toMatchObject({ use: 'other', amount: 0, ratio: null })
    await expect(page.getByRole('button', { name: `${name} 수정` })).toHaveCount(0)
    await page.goto('/flow?tab=accounts')
    await expect(page.getByTestId(`use-${id}`)).toHaveText('기타')
  } finally {
    if (id) await api(request, 'DELETE', `/api/accounts/${id}`)
    await api(request, 'PUT', '/api/settings', st0.settings)
  }
})

test('(spec 023 R-9) 흐름: an account’s 고치기 opens what sends to it — a target’s amount, the 여유 전부 target — never another target', async ({
  page,
  request,
}) => {
  type T = { id: string; name: string; kind: string; accountId: string | null }
  const st = (await (await request.get('/api/state')).json()) as {
    targets: T[]
    settings: { payAccountId: string | null }
  }
  const fixed = st.targets.find(
    (x) =>
      x.kind === 'fixed' &&
      x.accountId &&
      st.targets.filter((y) => y.accountId === x.accountId).length === 1,
  )
  const rest = st.targets.find(
    (x) =>
      x.kind === 'remainder' &&
      x.accountId &&
      st.targets.filter((y) => y.accountId === x.accountId).length === 1,
  )
  test.skip(
    !fixed || !rest,
    'the seed has a fixed target and a 여유 전부 target, each alone on its account',
  )
  await page.goto('/flow')
  const node = (id: string) => page.locator(`[data-testid=flow-map] [data-node="ac:${id}"]`)
  // a fixed target's account: the amount dialog of that very target
  await node(fixed!.accountId!).click()
  await page.getByTestId('box-edit').click()
  const amount = page.getByRole('dialog', { name: `${fixed!.name} 고치기` })
  await expect(amount).toBeVisible()
  await amount.getByRole('button', { name: '취소' }).click()
  // the account that only gets the left over: the 여유 전부 target's own dialog, not the first target's amount
  await node(rest!.accountId!).click()
  await page.getByTestId('box-edit').click()
  const target = page.getByRole('dialog', { name: '분배 대상 수정' })
  await expect(target).toBeVisible()
  await expect(target.getByRole('textbox').first()).toHaveValue(rest!.name)
  await expect(page.getByRole('dialog', { name: /고치기$/ })).toHaveCount(0)
})
