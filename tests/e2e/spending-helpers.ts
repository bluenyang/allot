import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

import { MARK as RUN, fillDate, fld, grpOf, type sheet } from './helpers'

export const MARK = `${RUN}-sp`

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
export type Sub = {
  id: string
  name: string
  amount: number
  currency: string
  vat: number
  status: string
  cycle: string
  plan: string
  note?: string
}
export type Change = {
  id: string
  subId: string
  effective: string | null
  to: Record<string, unknown>
  note: string
}
export type Spend = { id: string; name: string }
export type State = {
  subscriptions: Sub[]
  planChanges: Change[]
  spendings: Spend[]
  preferences: Record<string, unknown>
  settings: { billingDay: number; payDay: number; payShift?: string; monthBasis?: string }
}
export const state = async (request: APIRequestContext) =>
  (await api(request, 'GET', '/api/state')).json as State

/** This month in Korea (the page's own "today"). */
export const thisYm = () => new Date().toLocaleString('sv', { timeZone: 'Asia/Seoul' }).slice(0, 7)

/**
 * The month a card bill counts in (spec 018 S-5): the month of the last pay day strictly before its date — the pay that
 * pays it. Worked out here for calendar months with no weekend rule on the pay day, which is what the seed leaves;
 * `plainPay` says whether the settings are so, and the tests that use this check it first.
 */
export function cardYm(date: string, payDay: number) {
  const [y, m, d] = [Number(date.slice(0, 4)), Number(date.slice(5, 7)), Number(date.slice(8, 10))]
  const pay = Math.min(payDay, new Date(Date.UTC(y, m, 0)).getUTCDate())
  return d > pay ? date.slice(0, 7) : ymAdd(date.slice(0, 7), -1)
}
export const plainPay = (s: { payShift?: string; monthBasis?: string }) =>
  (s.payShift ?? 'none') === 'none' && (s.monthBasis ?? 'calendar') === 'calendar'

/** A one-off spending in this month: lump sum, one round, `left`. */
export const lump = (name: string, amount: number, payBy: 'salary' | 'card' | 'subs') => ({
  name,
  note: '',
  category: '생활',
  bought: `${thisYm()}-05`,
  amount,
  currency: 'KRW',
  fxRate: null,
  fxBuffer: null,
  how: 'lump',
  payBy,
  count: 1,
  fee: 0,
  interval: null,
  cancelled: false,
  rounds: [{ no: 1, date: `${thisYm()}-28`, amount, state: 'left', edited: false }],
})
/** Make spendings, run the check, always remove them by id and verify they are gone. */
export async function withSpendings(
  request: APIRequestContext,
  bodies: { name: string }[],
  run: (ids: string[]) => Promise<void>,
) {
  const ids: string[] = []
  try {
    for (const b of bodies) {
      const r = await api(request, 'POST', '/api/spendings', b)
      expect(r.status, `POST spending ${b.name}`).toBe(201)
      ids.push((r.json as Spend).id)
    }
    await run(ids)
  } finally {
    for (const id of ids) await api(request, 'DELETE', `/api/spendings/${id}`)
    const left = (await state(request)).spendings.filter((s) => ids.includes(s.id))
    expect(left, 'the test spendings are removed').toHaveLength(0)
  }
}
export const digits = (s: string) => {
  const n = Number(s.replace(/[^\d]/g, ''))
  return /[−-]/.test(s.split('₩')[0] ?? '') ? -n : n
}
// spec 022 R-4: the month's reflection card is the aside's "이 돈이 나가는 곳": three rows, in the same order as the card's
// three columns before (여유에서 빠지는 돈 · 구독 이체에 더하는 돈 · N월 여유), each a kit PanelRow (.mkrow: name, line, amount)
export const card = (page: Page) => page.getByTestId('spend-goes')
// the first and the last row carry their own testid (strip-out, spend-rest) in place of mkrow: the three in page order
export const col = (page: Page, i: number) =>
  card(page)
    .locator('[data-testid="strip-out"], [data-testid="mkrow"], [data-testid="spend-rest"]')
    .nth(i)
export const big = async (page: Page, i: number) =>
  digits(await col(page, i).locator('[data-testid="am"] b').first().innerText())
/** A view of the 구독 tab (spec 022: a segmented control 구독 보기, was a tab list). */
export const subView = (page: Page, name: string) =>
  page
    .getByRole('tablist', { name: '구독 보기' })
    .getByRole('tab', { name: new RegExp(`^${name}`) })
export const gCards = (page: Page) => page.locator('[data-testid="spkp"] [data-testid="spk"]')
export const firstWon = (s: string) => digits(s.match(/−?₩[\d,]+/)?.[0] ?? '')
/** A Dropdown (kit) by its title: its button is named "<title>: <value>". */
export const dd = (page: Page, title: string) =>
  page.getByRole('button', { name: new RegExp(`^${title}:`) })
/** 보는 달 → 전체: the whole list, as the tab showed it before spec 022 (the design shows the month first). */
export const allMonths = async (page: Page, all = '전체', label = '보는 달') =>
  page
    .getByRole('group', { name: label })
    .getByRole('button', { name: new RegExp(`^${all}`) })
    .click()

/** A status filter of the 구독 tab's list. */
export const subStatus = (page: Page, name: string) =>
  page
    .getByRole('group', { name: '상태로 거르기' })
    .getByRole('button', { name: new RegExp(`^${name}`) })

// ---------- W-6: the 할부 tab ----------
export const ymAdd = (ym: string, n: number) => {
  const d = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + n, 1))
  return d.toISOString().slice(0, 7)
}
export const todayKst = () =>
  new Date().toLocaleString('sv', { timeZone: 'Asia/Seoul' }).slice(0, 10)
export type R = {
  no: number
  date: string
  amount: number
  state: 'left' | 'paid' | 'merged'
  edited: boolean
}
export const rounds = (start: string, day: number, amounts: number[], paid = 0): R[] =>
  amounts.map((amount, i) => ({
    no: i + 1,
    date: `${ymAdd(start, i)}-${String(day).padStart(2, '0')}`,
    amount,
    state: i < paid ? 'paid' : 'left',
    edited: false,
  }))
export const instBody = (
  name: string,
  o: {
    how: 'installment' | 'split'
    payBy: 'card' | 'salary'
    amount: number
    fee?: number
    count: number
    rounds: R[]
    interval?: 'monthly'
  },
) => ({
  name,
  note: '',
  category: '가전',
  bought: `${thisYm()}-05`,
  amount: o.amount,
  currency: 'KRW',
  fxRate: null,
  fxBuffer: null,
  how: o.how,
  payBy: o.payBy,
  count: o.count,
  fee: o.fee ?? 0,
  interval: o.how === 'split' ? (o.interval ?? 'monthly') : null,
  cancelled: false,
  rounds: o.rounds,
})
export const kv = (page: Page, name: string) =>
  page
    .locator('[data-testid="spdet"] [data-testid="kv-tiles"] > div')
    .filter({ has: page.locator('[data-testid="kv-k"]', { hasText: new RegExp(`^${name}$`) }) })
export const listItem = (page: Page, name: string) =>
  page
    .locator('[data-testid="spi"]')
    .filter({ has: page.locator('b[data-testid="spnm"]', { hasText: new RegExp(`^${name}$`) }) })
/** Open a card's detail (its 회차 보기), unless it is open. */
export async function openInst(page: Page, name: string) {
  const b = listItem(page, name).locator('button[aria-expanded]')
  if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click()
  await expect(listItem(page, name).locator('[data-testid="spdet"]')).toBeVisible()
}
export const seg = (page: Page) => page.getByRole('group', { name: '상태로 거르기' })
// i names the card as before (0 left to pay, 1 this month's rounds, 2 fees); since spec 014 S-8 the rounds card comes first on the page
export const KCARD_AT = [1, 0, 2]
export const kcard = (page: Page, i: number) =>
  page
    .locator('[data-testid="spend-inst"] [data-testid="spkp"] [data-testid="spk"]')
    .nth(KCARD_AT[i]!)
export const kval = async (page: Page, i: number) =>
  firstWon(await kcard(page, i).locator('[data-testid="spkv"]').innerText())

// ---------- W-7: the three-step editor (spec 011 S-2, S-3, S-4, S-6, S-8; V-6, V-7) ----------
export const EDM = `${RUN}-ed`
export type FullSpend = {
  id: string
  name: string
  note: string
  category: string
  bought: string
  amount: number
  currency: string
  fxRate: number | null
  how: string
  payBy: string
  count: number
  fee: number
  interval: string | null
  cancelled: boolean
  rounds: R[]
}
export const mineEd = async (request: APIRequestContext) =>
  ((await state(request)) as unknown as { spendings: FullSpend[] }).spendings.filter((s) =>
    s.name.startsWith(EDM),
  )
export const byName = async (request: APIRequestContext, n: string) =>
  (await mineEd(request)).find((s) => s.name === `${EDM}-${n}`)!
/** Remove what the editor tests made, by id, and say it is gone. */
export async function cleanEd(request: APIRequestContext) {
  for (const s of await mineEd(request)) await api(request, 'DELETE', `/api/spendings/${s.id}`)
  expect(await mineEd(request), 'the editor tests leave no spending').toHaveLength(0)
}
// spec 022: the editor is a kit Dialog with its step line (ol.steps); a choice is a Seg named by its label (grpOf), a date
// a DateField in its field (fld), the method and the card Dropdowns (#sp-pay, #sp-card), the rounds a table in sp-plan
export const grp = (s: ReturnType<typeof sheet>, name: string) => grpOf(s, name)
export const next = (s: ReturnType<typeof sheet>) =>
  s.getByRole('button', { name: '다음', exact: true }).click()
export const planRows = (s: ReturnType<typeof sheet>) =>
  s.getByTestId('sp-plan').locator('tbody tr')
/** The question a save or a delete asks (spec 022: one more Dialog, "… 할까요?"; was an alertdialog). */
export const ask = (page: Page) => page.getByRole('dialog', { name: /할까요\?$/ })
export async function fillBought(
  s: ReturnType<typeof sheet>,
  name: string,
  amount: string,
  date?: string,
) {
  await s.getByTestId('sp-name').fill(name)
  await s.locator('#sp-amount').fill(amount)
  if (date) await fillDate(fld(s, '결제일'), date)
}
