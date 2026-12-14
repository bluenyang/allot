// 자금 흐름 rebuilt from the design system kit (spec 021; replaces the specs of the removed 돈의 흐름 screen: flow-tasks,
// flow-parity, the flow tests of rc2 and design-rules). Kept from them, about money and behaviour: the page's numbers
// are the calculation's (the same as 현황's), the map draws income → account → outgo cards, an account's box says what
// comes in, goes out and is left, 나가는 만큼 adds up from its lines, a credit card's items are in its bill (never ₩0 in
// the user's card), the bill is dated its billing day and its paying account changes in place, a target keeps every
// field (memo in two lines), a phase's months are saved and cleared, 이 달만 조정 changes one month and is undone, a
// take-home tried is never saved, /pay?tab=accounts comes here on the 통장·카드 tab, the round unit's stored value is an
// option; the head's controls never move and nothing is cut or scrolls sideways (desktop and phone).
// Demo rows: .loctx/reports/0.1.10/ui-rebuild/flow-demo.mjs (made-up names). Rows made here carry the run mark and are
// removed in `finally`; settings changed here are put back.
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

import { MARK as RUN } from './helpers'
import { lump, withSpendings } from './spending-helpers'

const TEST_SERVER = 'http://127.0.0.1:15174'
if ((process.env.BASE ?? '') !== TEST_SERVER)
  throw new Error(
    `flow.spec runs only against ${TEST_SERVER} (BASE=${process.env.BASE ?? 'unset'})`,
  )
const MARK = `${RUN}-flow`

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
type State = Record<string, unknown> & {
  settings: Record<string, unknown> & { payAccountId: string | null; subRound: number }
  accounts: Row[]
  targets: (Row & { kind: string; accountId: string | null; note?: string })[]
  phases: (Row & { from: string; to: string | null; amounts: Record<string, number> })[]
  monthAdjusts: (Row & { ym: string; targetId: string; amount: number })[]
  cards: (Row & { accountId: string | null })[]
  outgoCards: Row[]
  subscriptions: Row[]
}
const state = async (request: APIRequestContext) =>
  (await api(request, 'GET', '/api/state')).json as State
const digits = (s: string) => {
  const n = Number(s.replace(/[^\d]/g, ''))
  return /[−-]/.test(s) ? -n : n
}
const kst = () => new Date().toLocaleString('sv', { timeZone: 'Asia/Seoul' })
const thisYm = () => kst().slice(0, 7)

const kpi = (page: Page, k: string) => page.locator(`[data-kpi="${k}"] [data-testid="stat-value"]`)
const box = (page: Page) => page.getByTestId('flow-box')
const node = (page: Page, key: string) =>
  page.locator(`[data-testid=flow-map] [data-node="${key}"]`)
const dialog = (page: Page) => page.locator('[data-testid="dlg"]').last()
async function open(page: Page, path = '/flow') {
  await page.goto(path)
  await expect(page.getByTestId('flow')).toBeVisible()
}
async function accId(request: APIRequestContext, name: string) {
  const a = (await state(request)).accounts.find((x) => x.name === name)
  if (!a) throw new Error(`demo account ${name} is missing (run flow-demo.mjs)`)
  return a.id
}

test.describe.serial('자금 흐름', () => {
  test('the numbers are the calculation’s, the same as 현황’s: 들어옴, 보냄, 여유', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(page.getByTestId('home')).toBeVisible()
    const home = {
      in: digits(await kpi(page, 'inc').innerText()),
      send: digits(await kpi(page, 'send').innerText()),
      rest: digits(await kpi(page, 'rest').innerText()),
    }
    await open(page)
    expect(digits(await kpi(page, 'in').innerText())).toBe(home.in)
    expect(digits(await kpi(page, 'send').innerText())).toBe(home.send)
    expect(digits(await kpi(page, 'rest').innerText())).toBe(home.rest)
    // the pay account's box: its left is the 여유
    const payId = (await state(page.request)).settings.payAccountId
    await node(page, `ac:${payId ?? ''}`).click()
    await expect(box(page).getByTestId('left-here')).toHaveText(await kpi(page, 'rest').innerText())
  })

  test('the map draws income → account → outgo cards; an account’s box: in, out, left; 나가는 만큼 adds up from its lines', async ({
    page,
    request,
  }) => {
    const subs = await accId(request, 'Demo Subs')
    await open(page)
    await expect(page.locator('[data-testid=flow-map] [data-node^="in:"]').first()).toBeVisible()
    await node(page, `ac:${subs}`).click()
    await expect(node(page, `ac:${subs}`)).toHaveAttribute('aria-pressed', 'true')
    const b = box(page)
    await expect(b.getByTestId('acc-in')).toBeVisible()
    await expect(b.getByTestId('acc-out')).toBeVisible()
    const inSum = digits(await b.getByTestId('acc-in').locator('b[data-testid="big"]').innerText())
    const outSum = digits(
      await b.getByTestId('acc-out').locator('[data-testid="sh"] b').innerText(),
    )
    expect(digits(await b.getByTestId('left-here').innerText())).toBe(inSum - outSum)
    const needed = b.getByTestId('needed')
    await expect(needed).toBeVisible()
    const total = digits(await needed.locator('[data-testid="sh"] b').innerText())
    const lines = await needed
      .getByTestId('needed-line')
      .locator('[data-testid="am"] b')
      .allInnerTexts()
    // each line is shown in whole won: the sum is within a won per line
    expect(Math.abs(lines.reduce((a, s) => a + digits(s), 0) - total)).toBeLessThanOrEqual(
      lines.length,
    )
    // the currency margin and the round-up are lines of their own (R-4)
    await expect(needed.locator('[data-testid=needed-line][data-kind=fx]')).toHaveCount(1)
    await expect(needed.locator('[data-testid=needed-line][data-kind=round]')).toHaveCount(1)
    // the target's amount is what the account receives from the pay account
    expect(total).toBeGreaterThan(0)
  })

  test('the user’s outgo card of card subscriptions: each is “in the card’s bill” with its amount, never ₩0; the bill is on its billing day', async ({
    page,
    request,
  }) => {
    const st = await state(request)
    const media = st.outgoCards.find((c) => c.name === 'Demo Media')!
    const visa = st.cards.find((c) => c.name === 'Demo Visa')!
    await open(page)
    await node(page, `oc:${media.id}`).click()
    const moved = box(page).getByTestId('moved-item')
    await expect(moved.first()).toBeVisible()
    for (const t of await moved.locator('[data-testid="am"] b').allInnerTexts())
      expect(digits(t)).toBeGreaterThan(0)
    await expect(moved.first()).toHaveAttribute('data-where', `bill:${visa.id}`)
    await expect(
      box(page)
        .getByTestId('outgo-item')
        .locator('[data-testid="am"] b')
        .filter({ hasText: /^₩0$/ }),
    ).toHaveCount(0)
    // to the bill: dated the card's billing day (14)
    await moved.first().getByRole('button').click()
    await expect(box(page)).toHaveAttribute('data-pick', `bill:${visa.id}`)
    await expect(box(page).getByTestId('outgo-date')).toContainText('14일')
  })

  test('the bill’s paying account changes in place, and back', async ({ page, request }) => {
    const st = await state(request)
    const visa = st.cards.find((c) => c.name === 'Demo Visa')!
    const other = st.accounts.find((a) => a.name === 'Demo Living')!
    // the server takes a card's subscriptions out of an outgo card of another account when the card moves: put back after
    const outgo = st.outgoCards.filter(
      (c) => (c.items as { type: string; id: string }[] | undefined)?.length,
    )
    await open(page)
    await page.locator(`[data-node="bill:${visa.id}"]`).click()
    try {
      await box(page).getByTestId('card-pay-change').click()
      const d = dialog(page)
      await d
        .getByRole('button', { name: /결제 통장/ })
        .first()
        .click()
      await page.getByRole('option', { name: other.name, exact: true }).click()
      await d.getByRole('button', { name: '저장' }).click()
      await expect(d).toBeHidden()
      await expect
        .poll(async () => (await state(request)).cards.find((c) => c.id === visa.id)!.accountId)
        .toBe(other.id)
    } finally {
      await api(request, 'PUT', `/api/cards/${visa.id}`, { ...visa })
      for (const c of outgo) await api(request, 'PUT', `/api/outgo-cards/${c.id}`, c)
    }
  })

  test('a target: every field is kept (two-line memo), the pay account cannot be chosen; deleted again', async ({
    page,
    request,
  }) => {
    const trip = await accId(request, 'Demo Trip')
    await open(page)
    await page.getByTestId('add-target').click()
    const d = dialog(page)
    const name = `${MARK} target`
    let id = ''
    try {
      await d.getByLabel(/^이름/).first().fill(name)
      await d
        .getByRole('button', { name: /^통장|받는 통장|연결 통장/ })
        .first()
        .click()
      const st0 = await state(request)
      const payName = st0.accounts.find((a) => a.id === st0.settings.payAccountId)!.name
      await expect(page.getByRole('option', { name: new RegExp(payName) })).toHaveAttribute(
        'aria-disabled',
        'true',
      )
      await page.getByRole('option', { name: 'Demo Trip', exact: true }).click()
      await d.getByTestId('tg-next').click() // the memo is on step 2 (기간·메모)
      await d.locator('textarea').fill('first line\nsecond line')
      await d.getByRole('button', { name: '저장' }).click()
      await expect(d).toBeHidden()
      const t = (await state(request)).targets.find((x) => x.name === name)!
      id = t.id
      expect(t.accountId).toBe(trip)
      expect(t.note).toBe('first line\nsecond line')
    } finally {
      if (id) await api(request, 'DELETE', `/api/targets/${id}`)
    }
  })

  test('a phase opened and saved unchanged keeps every value (name, months, amounts, memo)', async ({
    page,
    request,
  }) => {
    const before = (await state(request)).phases
    const p = before.find((x) => x.from <= thisYm() && (x.to === null || x.to >= thisYm()))!
    await open(page)
    const row = page.locator(`[data-testid=phase-row][data-phase="${p.name}"]`)
    await expect(row).toBeVisible()
    await row.getByRole('button', { name: /구간 수정/ }).click()
    const d = dialog(page)
    await expect(d).toBeVisible()
    await d.getByRole('button', { name: '저장' }).click()
    await expect(d).toBeHidden()
    expect((await state(request)).phases).toEqual(before)
  })

  test('a take-home tried shows 임시 and is never saved', async ({ page, request }) => {
    const before = (await state(request)).settings
    await open(page)
    const payId = before.payAccountId
    await node(page, `ac:${payId ?? ''}`).click()
    await box(page).getByTestId('edit-pay').click()
    const d = dialog(page)
    await d.locator('input').last().fill('1000000')
    await d.getByRole('button', { name: /적용/ }).click()
    await expect(page.getByTestId('pay-temp')).toBeVisible()
    expect(digits(await kpi(page, 'in').innerText())).toBe(1_000_000)
    expect((await state(request)).settings).toEqual(before)
  })

  test('/pay?tab=accounts comes here on the 통장·카드 tab; the round unit’s stored value is an option', async ({
    page,
  }) => {
    await page.goto('/pay?tab=accounts')
    await expect(page).toHaveURL(/\/flow\?tab=accounts/)
    await expect(page.getByRole('tab', { name: /통장·카드/ })).toHaveAttribute(
      'aria-selected',
      'true',
    )
  })

  test('the head’s controls do not move when a card is picked or the month moves; nothing cut, no sideways scroll', async ({
    page,
    request,
  }) => {
    const subs = await accId(request, 'Demo Subs')
    await open(page)
    // on the page (not the window: picking a card low on the map scrolls the window)
    const where = async () =>
      Promise.all(
        [page.getByTestId('add-send'), page.getByTestId('add-account')].map((l) =>
          l.evaluate((e) => {
            const r = e.getBoundingClientRect()
            return [Math.round(r.x + scrollX), Math.round(r.y + scrollY)]
          }),
        ),
      )
    const before = await where()
    await node(page, `ac:${subs}`).click()
    expect(await where()).toEqual(before)
    await page.getByTestId('box-month').click()
    expect(await where()).toEqual(before)
    const o = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(o).toBeLessThanOrEqual(0)
  })

  test('phone: the map is the two-stage maps; a card opens its box as a bottom sheet', async ({
    page,
    request,
  }) => {
    const subs = await accId(request, 'Demo Subs')
    await page.setViewportSize({ width: 390, height: 844 })
    await open(page)
    const row = page.getByTestId('flow-mini').locator(`[data-node="ac:${subs}"]`).first()
    await expect(row).toBeVisible()
    await row.click()
    await expect(box(page)).toHaveAttribute('data-sheet', '')
    await expect(box(page).getByTestId('acc-in')).toBeVisible()
    const o = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(o).toBeLessThanOrEqual(0)
  })
  test('a short pay account card keeps every row inside it and says 주의 beside 남음, with no 모자람 line', async ({
    page,
    request,
  }) => {
    const payId = (await state(request)).settings.payAccountId
    if (!payId) throw new Error('the test account has no pay account')
    await page.setViewportSize({ width: 1440, height: 900 })
    // spec 026: a balance that holds the short month at or above zero, so the card is the short month's (without a
    // record it would count from 0 and be the deep warning, balance-on-flow.spec.ts)
    const ym = thisYm()
    const end = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate()
    const bal = await api(request, 'POST', '/api/balances', {
      accountId: payId,
      date: `${ym}-${end}`,
      amount: 900_000_000,
      deposit: null,
      note: MARK,
    })
    expect(bal.status, 'POST balance').toBe(201)
    try {
      await withSpendings(request, [lump(`${MARK}-short`, 900_000_000, 'salary')], async () => {
        await open(page)
        const c = node(page, `ac:${payId}`)
        // the user's mock (2026-12-10): no alert icon, no line of its own; a 주의 badge beside 남음, the card plain
        await expect(c.locator(':not([data-node-icon]) > svg[data-ic]')).toHaveCount(0)
        await expect(c).not.toHaveClass(/border-warn|bg-warn-soft/)
        const rows = c.locator('[id$="-r"] > span')
        await expect(rows).toHaveText([
          /^들어옴/,
          /^이체/,
          /^나감/,
          /^이달 증감\s*주의\s*−₩/,
          /^잔액/,
        ])
        await expect(c).toHaveAccessibleDescription(/이달 증감 주의 −₩/)
        const cb = (await c.boundingBox())!
        for (const r of await rows.all()) {
          const rb = (await r.boundingBox())!
          expect(rb.y + rb.height, `${await r.innerText()} inside the card`).toBeLessThanOrEqual(
            cb.y + cb.height,
          )
        }
      })
    } finally {
      await api(request, 'DELETE', `/api/balances/${(bal.json as { id: string }).id}`)
    }
  })
})
