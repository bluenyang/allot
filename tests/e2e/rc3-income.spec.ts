// spec 020 (0.1.10-rc.3) plan 1, stage B: the income page as the canvas NextIncome and the actual-amount dialog (R-3,
// R-5, D-2). The three tabs render; the salary's actual amount written in the dialog turns its row 확인됨 with the
// difference, and the month's left over moves by it; '아직 안 들어옴' puts it back to 예상; receipts written the old way
// (two in a month, no date, no source) read back the same on the new screen; 현황's '월급 받은 금액' is the same dialog.
// Every receipt made here is removed by id in `finally` (the run mark is in its memo).
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { MARK as RUN, choose, readMonth, saveSheet, sheet } from './helpers'

// It writes receipts: only on the throwaway test server (:15174), never the staging stack the user uses.
const TEST_SERVER = 'http://127.0.0.1:15174'
if ((process.env.BASE ?? '') !== TEST_SERVER) throw new Error(`rc3-income.spec runs only against ${TEST_SERVER} (BASE=${process.env.BASE ?? 'unset'})`)

const MARK = `${RUN}-r3i`

async function api(request: APIRequestContext, method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, data?: unknown) {
  const base = test.info().project.use.baseURL!
  const r = await request.fetch(path, { method, data, headers: { origin: base } })
  return { status: r.status(), json: await r.json().catch(() => null) }
}
type Receipt = { id: string; itemId: string | null; ym: string; amount: number; date: string | null; note?: string; source?: string }
type State = { settings: { netPay: number; payDay: number }; incomeReceipts: Receipt[] }
const state = async (request: APIRequestContext) => (await api(request, 'GET', '/api/state')).json as State

const won = (n: number) => `${n < 0 ? '−' : ''}₩${Math.abs(n).toLocaleString('en-US')}`
const digits = (s: string) => {
  const n = Number(s.replace(/[^\d]/g, ''))
  return /[−-]/.test(s) ? -n : n
}
const kst = () => new Date().toLocaleString('sv', { timeZone: 'Asia/Seoul' })
const thisYm = () => kst().slice(0, 7)
const ymAdd = (ym: string, n: number) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7)
const monthKo = (ym: string) => `${Number(ym.slice(5, 7))}월`

/** The first month after this one (1 to 24 ahead) with no salary receipt and no month in `skip`: the test's own month. */
async function freeMonth(request: APIRequestContext, skip: string[] = []) {
  const st = await state(request)
  for (let k = 1; k <= 24; k++) {
    const ym = ymAdd(thisYm(), k)
    if (!skip.includes(ym) && !st.incomeReceipts.some((r) => r.itemId === null && r.ym === ym)) return { ym, k }
  }
  throw new Error('no month without a salary receipt in the next two years')
}
const monthField = (page: Page) => page.getByRole('group', { name: '달 선택' })
/** Open 수입 on this month, then step to the month `k` months ahead with the head's month field. */
async function openAt(page: Page, ym: string, k: number) {
  await page.goto('/income')
  await expect(page.locator('header.ph h1')).toHaveText('수입')
  await expect(page.getByTestId('income-month')).toBeVisible()
  for (let i = 0; i < k; i++) await monthField(page).getByRole('button', { name: '다음 달' }).click()
  await expect.poll(() => readMonth(monthField(page))).toBe(ym)
}
/** The month's left over the head card's link names ("11월 여유 ₩1,234 보기 →"). */
async function leftOver(page: Page) {
  const text = await page.getByTestId('income-summary').getByRole('link').innerText()
  return digits(text.replace(/^.*여유\s+/, '').replace(/\s*보기.*$/, ''))
}
const kpi = (page: Page, k: 'expected' | 'received' | 'diff') => page.locator(`[data-kpi="${k}"] .kt b`)

test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: 1440, height: 900 }) })

test('(R-5) the head card, the bar and the three tabs: 받은 돈, 정기 수입, 예상과의 차이', async ({ page }) => {
  await page.goto('/income')
  await expect(page.locator('header.ph h1')).toHaveText('수입')
  await expect(page.locator('[data-kpi]')).toHaveCount(3)
  await expect(page.getByTestId('income-summary').getByRole('group', { name: /들어올 돈: 확인됨과 아직 예상/ })).toBeVisible()
  const tabs = page.getByRole('tablist', { name: '수입 보기' })
  await expect(tabs.getByRole('tab')).toHaveText([/^받은 돈/, /^정기 수입/, /^예상과의 차이/])
  await expect(page.getByTestId('income-month')).toBeVisible()
  await expect(page.getByTestId('inc-row-salary')).toContainText('월급')
  await expect(page.getByTestId('inc-total')).toBeVisible()
  await tabs.getByRole('tab', { name: /^정기 수입/ }).click()
  await expect(page.getByTestId('income-regular')).toBeVisible()
  await expect(page.getByTestId('reg-salary').getByRole('button', { name: '월급 고치기' })).toBeVisible()
  await expect(page.getByTestId('income-month')).toHaveCount(0)
  await tabs.getByRole('tab', { name: /^예상과의 차이/ }).click()
  const hist = page.getByTestId('income-history')
  await expect(hist.locator('.bc')).toHaveCount(6)
  // the kit's chart: each bar shows its drawn tooltip on hover, and the legend names both sides
  await hist.locator('.bc').last().hover()
  await expect(page.getByRole('tooltip')).toHaveText(/^\d+월 [+−±]₩[\d,]+$/)
  await expect(hist.locator('.klegend')).toContainText('예상보다 많이 받음')
  // the info box only shows
  await expect(page.getByRole('complementary', { name: /들어오는 돈$/ })).toContainText('들어오는 날')
})

test('(R-3, R-5) the salary\'s actual amount: 확인됨 with the difference, the left over moves by it; 아직 안 들어옴 puts it back', async ({ page, request }) => {
  const st = await state(request)
  const pay = st.settings.netPay
  const { ym, k } = await freeMonth(request)
  const before = new Set(st.incomeReceipts.map((r) => r.id))
  const made = async () => (await state(request)).incomeReceipts.filter((r) => !before.has(r.id))
  const title = `월급 · ${monthKo(ym)} 실제 금액`
  const row = page.getByTestId('inc-row-salary')
  try {
    await openAt(page, ym, k)
    await expect(row.getByRole('img', { name: /^월급, 예상/ })).toBeVisible()
    await expect(row.getByTestId('received')).toHaveText('—')
    const left0 = await leftOver(page)
    const total0 = digits(await kpi(page, 'received').innerText())

    await row.getByRole('button', { name: '월급 실제 금액 넣기' }).click()
    const d = sheet(page, title)
    // the amount starts at the expected one; the date is empty; the source is 직접 입력
    await expect(d.locator('#act-amount')).toHaveValue(pay.toLocaleString('en-US'))
    await expect(d.getByTestId('actual-vs')).toHaveText('예상과 같아요')
    await expect(d.locator('#act-source')).toHaveText('직접 입력')
    await d.locator('#act-amount').fill(String(pay + 12_345))
    await expect(d.getByTestId('actual-vs')).toHaveText('예상보다 +₩12,345')
    await expect(d.getByTestId('actual-effect')).toHaveAttribute('data-kind', 'left')
    await expect(d.getByTestId('actual-effect')).toContainText(`${monthKo(ym)} 여유 ${won(left0)} → ${won(left0 + 12_345)}`)
    await expect(d.getByTestId('actual-effect')).toContainText('이체액은 그대로예요')
    await choose(d.locator('#act-source'), { label: '영수증' })
    await d.getByRole('button', { name: /메모/ }).click()
    await d.locator('#act-note').fill(MARK)
    await saveSheet(page, title)

    const [r] = await made()
    expect(r).toMatchObject({ itemId: null, ym, amount: pay + 12_345, date: null, source: 'receipt', note: MARK })
    await expect(row.getByRole('img', { name: /^월급, 확인됨, 실제 금액 ₩[\d,]+ · 영수증/ })).toBeVisible()
    await expect(row.getByTestId('received')).toHaveText(won(pay + 12_345))
    await expect(row.getByTestId('diff')).toHaveText('+₩12,345')
    await expect(kpi(page, 'received')).toHaveText(won(total0 + 12_345))
    expect(await leftOver(page), 'the left over moves by the difference').toBe(left0 + 12_345)

    // back to 예상: the row's button opens the month's receipt, '아직 안 들어옴' removes it
    await row.getByRole('button', { name: '월급 실제 금액 고치기' }).click()
    const list = page.getByTestId('receipt-list')
    await expect(list.locator('li')).toHaveCount(1)
    await expect(list).toContainText('날짜 없음 · 영수증')
    await list.getByRole('button', { name: `${won(pay + 12_345)} 고치기` }).click()
    const e = sheet(page, title)
    await expect(e.locator('#act-amount')).toHaveValue((pay + 12_345).toLocaleString('en-US'))
    await expect(e.locator('#act-note')).toHaveValue(MARK)
    await e.getByTestId('actual-revert').click()
    await expect(e).toBeHidden()
    expect(await made()).toHaveLength(0)
    await expect(row.getByRole('img', { name: /^월급, 예상/ })).toBeVisible()
    await expect(row.getByTestId('received')).toHaveText('—')
    expect(await leftOver(page)).toBe(left0)
  } finally {
    for (const x of await made()) await api(request, 'DELETE', `/api/income-receipts/${x.id}`)
    expect(await made()).toHaveLength(0)
  }
})

test('(D-2, parity) receipts written the old way — two in a month, no date, no source — read back the same on the new screen', async ({ page, request }) => {
  const st = await state(request)
  const { ym, k } = await freeMonth(request)
  const ids: string[] = []
  try {
    for (const amount of [1_000_000, 2_345_678]) {
      // the body of the page before spec 020: no source
      const res = await api(request, 'POST', '/api/income-receipts', { itemId: null, ym, amount, date: null, note: `${MARK}-old` })
      expect(res.status).toBe(201)
      ids.push((res.json as Receipt).id)
    }
    const saved = (await state(request)).incomeReceipts.filter((r) => ids.includes(r.id))
    expect(saved.map((r) => [r.amount, r.date, r.source])).toEqual([[1_000_000, null, 'manual'], [2_345_678, null, 'manual']])

    await openAt(page, ym, k)
    const row = page.getByTestId('inc-row-salary')
    await expect(row.getByTestId('received')).toHaveText(won(3_345_678))
    await expect(row.getByTestId('diff')).toHaveText(`${3_345_678 - st.settings.netPay > 0 ? '+' : '−'}${won(Math.abs(3_345_678 - st.settings.netPay))}`)
    await expect(row.getByRole('img', { name: /^월급, 확인됨/ })).toBeVisible()
    await row.getByRole('button', { name: '월급 실제 금액 고치기' }).click()
    const list = page.getByTestId('receipt-list')
    await expect(list.locator('li')).toHaveCount(2)
    for (const li of await list.locator('li').all()) await expect(li).toContainText(`날짜 없음 · 직접 입력 · ${MARK}-old`)
    await expect(page.getByRole('form', { name: `월급 · ${monthKo(ym)} 받은 금액` })).toContainText(`합계 ${won(3_345_678)}`)
    // one of them in the dialog: its amount, no date, 직접 입력; the other one counts with it
    await list.getByRole('button', { name: `${won(1_000_000)} 고치기` }).click()
    const d = sheet(page, `월급 · ${monthKo(ym)} 실제 금액`)
    await expect(d.locator('#act-amount')).toHaveValue('1,000,000')
    await expect(d.locator('#act-source')).toHaveText('직접 입력')
    await expect(d.getByTestId('actual-vs')).toContainText(`이 달에 적은 다른 금액 ${won(2_345_678)}와 합해요`)
    await expect(d.getByTestId('actual-revert')).toHaveText('이 금액 지우기')
    await d.getByRole('button', { name: '취소', exact: true }).click()
    await expect(d).toBeHidden()
    // nothing was changed by looking
    const after = (await state(request)).incomeReceipts.filter((r) => ids.includes(r.id))
    expect(after).toEqual(saved)
  } finally {
    for (const id of ids) await api(request, 'DELETE', `/api/income-receipts/${id}`)
  }
})

test('(R-5) 현황\'s 월급 받은 금액 opens the same actual-amount dialog', async ({ page, request }) => {
  const { ym, k } = await freeMonth(request)
  // the month the pages share: set on 수입, then 현황 shows it
  await openAt(page, ym, k)
  await page.locator('aside.side').getByRole('link', { name: /^현황/ }).first().click()
  await expect.poll(() => readMonth(page.getByRole('group', { name: '현황 달' }))).toBe(ym)
  await page.locator('[data-kpi="inc"] .kpov').click()
  await page.getByTestId('home-salary').click()
  const d = sheet(page, `월급 · ${monthKo(ym)} 실제 금액`)
  await expect(d).toBeVisible()
  // the DateField's trigger takes the popover's own id, so the date is found by its labelled group
  for (const id of ['#act-amount', '#act-source']) await expect(d.locator(id)).toBeVisible()
  await expect(d.getByRole('group', { name: /^날짜/ })).toBeVisible()
  // the old dialog's fields renamed: 받은 금액 → 실제 금액, 받은 날 → 날짜
  await expect(d.locator('label[for="act-amount"]')).toContainText('실제 금액')
  await expect(d.locator('label[for="act-date"]')).toContainText('날짜')
  await expect(d.getByTestId('actual-effect')).toContainText(`${monthKo(ym)} 여유`)
  await expect(d.getByTestId('actual-effect')).toContainText('이체액은 그대로예요')
  await d.getByRole('button', { name: '취소', exact: true }).click()
  await expect(d).toBeHidden()
})
