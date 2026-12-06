import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test'

import { MARK as RUN } from './helpers'

export const MARK = `${RUN}-inc`

export async function api(
  request: APIRequestContext,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  data?: unknown,
) {
  const base = test.info().project.use.baseURL!
  const r = await request.fetch(path, { method, data, headers: { origin: base } })
  return { status: r.status(), json: await r.json().catch(() => null) }
}
export type Settings = Record<string, unknown> & { netPay: number; payDay: number }
export type Income = {
  id: string
  name: string
  cycle: 'monthly' | 'yearly'
  month: number | null
  day: number
  amount: number
  accountId: string | null
  note?: string
}
export type Receipt = {
  id: string
  itemId: string | null
  ym: string
  amount: number
  date: string | null
  note?: string
  source?: string
}
export type Extra = { id: string; date: string; name: string; amount: number; note?: string }
export type State = {
  settings: Settings
  incomes: Income[]
  incomeReceipts: Receipt[]
  incomeExtras: Extra[]
  preferences: Record<string, unknown>
}
export const state = async (request: APIRequestContext) =>
  (await api(request, 'GET', '/api/state')).json as State

export const won = (n: number) => `${n < 0 ? '−' : ''}₩${Math.abs(n).toLocaleString('en-US')}`
export const digits = (s: string) => {
  const n = Number(s.replace(/[^\d]/g, ''))
  return /[−-]/.test(s) ? -n : n
}
export const kst = () => new Date().toLocaleString('sv', { timeZone: 'Asia/Seoul' })
export const thisYm = () => kst().slice(0, 7)
export const todayKst = () => kst().slice(0, 10)
export const ymAdd = (ym: string, n: number) =>
  new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7)
export const monthKo = (ym: string) => `${Number(ym.slice(5, 7))}월`

export const kpi = (page: Page, k: 'expected' | 'received' | 'diff') =>
  page.locator(`[data-kpi="${k}"] [data-testid="stat-value"]`)
export const tab = (page: Page, name: string) =>
  page.getByRole('tab', { name: new RegExp(`^${name}`) }).click()
export const dialog = (page: Page, name: string | RegExp) => page.getByRole('dialog', { name })
/** The month the 받은 돈 tab totals ("12월 합계"). */
export const monthHead = (page: Page) => page.getByTestId('inc-total').locator('b').first()
export const row = (page: Page, key: string) => page.getByTestId(`inc-row-${key}`)
/** The month's 여유 the aside names ("…지금 여유는 ₩1,234"). */
export async function leftOver(page: Page) {
  return digits(await page.getByTestId('box-left').innerText())
}
/** 현황's 여유 (its 여유 tile). */
export async function homeLeftOver(page: Page) {
  await page.goto('/')
  return digits(await page.locator('[data-kpi="rest"] [data-testid="stat-value"]').innerText())
}
export async function openIncome(page: Page) {
  await page.goto('/income')
  await expect(page.getByTestId('income').locator('h1')).toHaveText('수입')
}
/** Open 수입, then step `k` months ahead with the hero's month picker. */
export async function openAt(page: Page, ym: string, k: number) {
  await openIncome(page)
  for (let i = 0; i < k; i++)
    await page
      .getByRole('group', { name: '달 선택' })
      .getByRole('button', { name: '뒤 달' })
      .click()
  await expect(monthHead(page)).toHaveText(`${monthKo(ym)} 합계`)
}
/** The first month after this one (1 to 24 ahead) with no salary receipt: the test's own month. */
export async function freeMonth(request: APIRequestContext) {
  const st = await state(request)
  for (let k = 1; k <= 24; k++) {
    const ym = ymAdd(thisYm(), k)
    if (!st.incomeReceipts.some((r) => r.itemId === null && r.ym === ym)) return { ym, k }
  }
  throw new Error('no month without a salary receipt in the next two years')
}
/** Pick an option of a kit drawn select named `label` inside `scope`. */
export async function pick(scope: Locator, label: string, option: string) {
  await scope.getByRole('button', { name: new RegExp(`^${label} `) }).click()
  await scope.page().getByRole('listbox').getByRole('option', { name: option, exact: true }).click()
  await expect(scope.page().getByRole('listbox')).toHaveCount(0)
}
