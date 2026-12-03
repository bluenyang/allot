// 수입 rebuilt from the design system kit (0.1.10 UI rebuild of spec 014 S-2–S-4, spec 020 R-5; replaces the specs of the
// removed screen: the old income.spec.ts, rc3-income.spec.ts and the two 수입 tests of rc1-calc.spec.ts, A-46 and A-47).
// The hero answers expected / received / difference → 여유 with the bar; the tabs 받은 돈 (the month's lines with their
// marks and receipt buttons), 정기 수입 (the salary and the regular incomes, each with its dialog) and 예상과의 차이 (six
// months); the info box only shows. Every input opens in a kit dialog. Rows made here carry the run mark or are listed by
// id and are removed in `finally`; the settings and preferences changed here are put back.
import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test'
import { MARK as RUN } from './helpers'

// It writes rows and settings: only on the throwaway test server (:15174), never the staging stack the user uses.
const TEST_SERVER = 'http://127.0.0.1:15174'
if ((process.env.BASE ?? '') !== TEST_SERVER) throw new Error(`income.spec runs only against ${TEST_SERVER} (BASE=${process.env.BASE ?? 'unset'})`)

const MARK = `${RUN}-inc`

async function api(request: APIRequestContext, method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, data?: unknown) {
  const base = test.info().project.use.baseURL!
  const r = await request.fetch(path, { method, data, headers: { origin: base } })
  return { status: r.status(), json: await r.json().catch(() => null) }
}
type Settings = Record<string, unknown> & { netPay: number; payDay: number }
type Income = { id: string; name: string; cycle: 'monthly' | 'yearly'; month: number | null; day: number; amount: number; accountId: string | null; note?: string }
type Receipt = { id: string; itemId: string | null; ym: string; amount: number; date: string | null; note?: string; source?: string }
type Extra = { id: string; date: string; name: string; amount: number; note?: string }
type State = { settings: Settings; incomes: Income[]; incomeReceipts: Receipt[]; incomeExtras: Extra[]; preferences: Record<string, unknown> }
const state = async (request: APIRequestContext) => (await api(request, 'GET', '/api/state')).json as State

const won = (n: number) => `${n < 0 ? '−' : ''}₩${Math.abs(n).toLocaleString('en-US')}`
const signed = (n: number) => (n === 0 ? '±₩0' : `${n > 0 ? '+' : '−'}₩${Math.abs(n).toLocaleString('en-US')}`)
const digits = (s: string) => {
  const n = Number(s.replace(/[^\d]/g, ''))
  return /[−-]/.test(s) ? -n : n
}
const kst = () => new Date().toLocaleString('sv', { timeZone: 'Asia/Seoul' })
const thisYm = () => kst().slice(0, 7)
const todayKst = () => kst().slice(0, 10)
const ymAdd = (ym: string, n: number) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7)
const monthKo = (ym: string) => `${Number(ym.slice(5, 7))}월`

const kpi = (page: Page, k: 'expected' | 'received' | 'diff') => page.locator(`.stat[data-kpi="${k}"] .stv`)
const tab = (page: Page, name: string) => page.getByRole('tab', { name: new RegExp(`^${name}`) }).click()
const dialog = (page: Page, name: string | RegExp) => page.getByRole('dialog', { name })
/** The month the 받은 돈 tab totals ("12월 합계"). */
const monthHead = (page: Page) => page.getByTestId('inc-total').locator('b').first()
const row = (page: Page, key: string) => page.getByTestId(`inc-row-${key}`)
/** The month's 여유 the aside names ("…지금 여유는 ₩1,234"). */
async function leftOver(page: Page) {
  return digits(await page.getByTestId('box-left').innerText())
}
/** 현황's 여유 (its 여유 tile). */
async function homeLeftOver(page: Page) {
  await page.goto('/')
  return digits(await page.locator('.stat[data-kpi="rest"] .stv').innerText())
}
async function openIncome(page: Page) {
  await page.goto('/income')
  await expect(page.getByTestId('income').locator('h1')).toHaveText('수입')
}
/** Open 수입, then step `k` months ahead with the hero's month picker. */
async function openAt(page: Page, ym: string, k: number) {
  await openIncome(page)
  for (let i = 0; i < k; i++) await page.getByRole('group', { name: '달 선택' }).getByRole('button', { name: '뒤 달' }).click()
  await expect(monthHead(page)).toHaveText(`${monthKo(ym)} 합계`)
}
/** The first month after this one (1 to 24 ahead) with no salary receipt: the test's own month. */
async function freeMonth(request: APIRequestContext) {
  const st = await state(request)
  for (let k = 1; k <= 24; k++) {
    const ym = ymAdd(thisYm(), k)
    if (!st.incomeReceipts.some((r) => r.itemId === null && r.ym === ym)) return { ym, k }
  }
  throw new Error('no month without a salary receipt in the next two years')
}
/** Pick an option of a kit drawn select named `label` inside `scope`. */
async function pick(scope: Locator, label: string, option: string) {
  await scope.getByRole('button', { name: new RegExp(`^${label} `) }).click()
  await scope.page().getByRole('listbox').getByRole('option', { name: option, exact: true }).click()
  await expect(scope.page().getByRole('listbox')).toHaveCount(0)
}

test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: 1440, height: 900 }) })

test('the hero, the bar, the three tabs and the info box; the numbers add up', async ({ page, request }) => {
  const st = await state(request)
  await openIncome(page)
  const exp = digits(await kpi(page, 'expected').innerText())
  const got = digits(await kpi(page, 'received').innerText())
  expect(digits(await kpi(page, 'diff').innerText())).toBe(got - exp)
  await expect(page.locator('.stat[data-kpi="diff"] a')).toHaveAttribute('href', '/')
  expect(await leftOver(page), 'the aside names 현황\'s 여유').toBe(await homeLeftOver(page))
  await openIncome(page)
  await expect(page.getByTestId('income-bar').getByRole('group', { name: /들어올 돈: 확인됨과 아직 예상/ })).toBeVisible()
  await expect(page.getByTestId('income-phase')).toBeVisible()
  const tabs = page.getByRole('tablist', { name: '수입 보기' })
  await expect(tabs.getByRole('tab')).toHaveText([/^받은 돈/, /^정기 수입\s*\d+$/, /^예상과의 차이/])
  // 받은 돈: the salary first, a line per regular income of the month and per once-only income; the total
  await expect(row(page, 'salary')).toContainText('월급')
  await expect(row(page, 'salary')).toContainText(`매달 ${st.settings.payDay}일`)
  await expect(page.getByTestId('inc-total')).toContainText(won(got))
  await expect(page.getByTestId('confirmed-n')).toHaveText(/^\d+ \/ \d+ 확인됨$/)
  // the info box only shows: no input in it
  const box = page.getByTestId('income-box')
  await expect(box).toHaveAttribute('aria-label', `${monthKo(thisYm())} 들어오는 돈`)
  await expect(page.getByTestId('income-salary')).toContainText('지난')
  await expect(box).toContainText('들어오는 날')
  await expect(box).toContainText('여유로 가는 차이')
  await expect(box.getByTestId('box-diff')).toHaveText(await kpi(page, 'diff').innerText())
  await expect(box.locator('input, textarea')).toHaveCount(0)
  // 정기 수입
  await tab(page, '정기 수입')
  await expect(page.getByTestId('reg-salary')).toContainText(won(st.settings.netPay))
  await expect(page.getByTestId('reg-salary').getByRole('button', { name: '월급 고치기' })).toBeVisible()
  await expect(page.getByTestId('income-month')).toHaveCount(0)
  // 예상과의 차이: six two-sided bars, this month last; each bar's tooltip has its month's numbers, the legend names the colours
  await tab(page, '예상과의 차이')
  const hist = page.getByTestId('income-history')
  const bars = hist.locator('.dbcol')
  await expect(bars).toHaveCount(6)
  await expect(hist.locator('.klegend')).toHaveText(/더 받음 \(여유 늘어남\)\s*덜 받음 \(여유 줄어듦\)\s*아직 안 적음/)
  const last = bars.last()
  await expect(last).toHaveClass(/now/)
  await expect(last.locator('.dbm')).toHaveText(monthKo(thisYm()))
  // a month with nothing written yet is a dashed outline (spec 022 R-4), its tooltip says so
  const written = (await last.locator('.dbnone').count()) === 0
  const want = written
    ? `${thisYm().slice(0, 4)}년 ${monthKo(thisYm())} · 예상 ${won(exp)} · 받은 돈 ${won(got)} · 차이 ${signed(got - exp)}`
    : `${thisYm().slice(0, 4)}년 ${monthKo(thisYm())} · 아직 안 적음 · 예상 ${won(exp)}`
  await expect(last).toHaveAttribute('aria-label', want)
  await last.hover()
  await expect(page.getByRole('tooltip')).toHaveText(want)
  // a bar above the line for more, below for less
  const side = !written ? '.dbup > i.dbnone' : got - exp > 0 ? '.dbup > i' : got - exp < 0 ? '.dbdn > i' : '.dbax > i'
  await expect(last.locator(side)).toHaveCount(1)
  // the tab stays when the page is left and opened again
  await page.getByRole('link', { name: /^현황/ }).first().click()
  await page.getByTestId('home').waitFor()
  await page.getByRole('link', { name: /^수입/ }).first().click()
  await expect(page.getByTestId('income-history')).toBeVisible()
  await tab(page, '받은 돈')
})

test('on a phone nothing scrolls sideways and the tiles keep their names whole', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openIncome(page)
  // the phone's tabs are a segmented control with short names (the design's MIncome)
  for (const name of ['받은 돈', '정기', '차이']) {
    await page.getByRole('group', { name: '수입 보기' }).getByRole('button', { name, exact: true }).click()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), name).toBe(true)
  }
  // the 받은 돈 number's name on one line
  const label = page.locator('.isum [data-kpi="received"] small').first()
  const box = (await label.boundingBox())!
  expect(box.height).toBeLessThan(24)
})

test('a regular income: added, edited to yearly (the day stays, the month comes beside it), deleted with its receipts — the question says so', async ({ page, request }) => {
  const ym = thisYm()
  const name = `${MARK}-reg`
  const mine = async () => (await state(request)).incomes.filter((x) => x.name.startsWith(name))
  try {
    await openIncome(page)
    const exp0 = digits(await kpi(page, 'expected').innerText())
    await page.getByRole('button', { name: '수입 추가' }).first().click()
    let d = dialog(page, '수입 추가')
    await d.getByLabel('이름').fill(name)
    await pick(d, '들어오는 날', '10일')
    // nothing typed for the amount: refused with the old message, nothing saved
    await d.getByRole('button', { name: '저장', exact: true }).click()
    await expect(d.getByRole('alert')).toHaveText('금액을 적어 주세요')
    await d.getByLabel('예상 금액').fill('150000')
    await d.getByRole('button', { name: '저장', exact: true }).click()
    await expect(d).toBeHidden()
    const [made] = await mine()
    expect(made).toMatchObject({ name, cycle: 'monthly', month: null, day: 10, amount: 150_000, accountId: null })
    await expect(row(page, made!.id)).toContainText('매달 10일')
    await expect(row(page, made!.id).locator('.mk.est')).toHaveCount(1)
    await expect(kpi(page, 'expected')).toHaveText(won(exp0 + 150_000))

    // monthly → yearly in another month: the day keeps its place, the month appears; it leaves this month's lines
    const other = ymAdd(ym, 2)
    const title = `수입 수정 · ${name}`
    await tab(page, '정기 수입')
    await page.getByRole('button', { name: `${name} 고치기` }).click()
    d = dialog(page, title)
    await expect(d.getByLabel('이름')).toHaveValue(name)
    const dayAt = (await d.getByRole('button', { name: /^들어오는 날 / }).boundingBox())!
    await d.getByRole('button', { name: '해마다', exact: true }).click()
    const dayNow = (await d.getByRole('button', { name: /^들어오는 날 / }).boundingBox())!
    expect([dayNow.x, dayNow.y]).toEqual([dayAt.x, dayAt.y])
    await pick(d, '들어오는 달', `${Number(other.slice(5, 7))}월`)
    await d.getByLabel('예상 금액').fill('1000000')
    await d.getByRole('button', { name: '저장', exact: true }).click()
    await expect(d).toBeHidden()
    const [edited] = await mine()
    expect(edited).toMatchObject({ cycle: 'yearly', month: Number(other.slice(5, 7)), day: 10, amount: 1_000_000 })
    await expect(page.getByTestId(`reg-${made!.id}`)).toContainText('해마다')
    await expect(page.getByTestId(`reg-${made!.id}`)).toContainText(`다음: ${other.slice(0, 4)}년 ${monthKo(other)}`)
    await tab(page, '받은 돈')
    await expect(row(page, made!.id)).toHaveCount(0)
    await expect(kpi(page, 'expected')).toHaveText(won(exp0))

    // a receipt for it goes with it, and the question says so; 그대로 두기 keeps it
    expect((await api(request, 'POST', '/api/income-receipts', { itemId: made!.id, ym: other, amount: 900_000, date: null, note: MARK })).status).toBe(201)
    await openIncome(page)
    await tab(page, '정기 수입')
    await page.getByRole('button', { name: `${name} 고치기` }).click()
    await dialog(page, title).getByRole('button', { name: '삭제', exact: true }).click()
    const ask = dialog(page, `${name}을(를) 삭제할까요?`)
    await expect(ask).toContainText('받은 금액 1건도 같이 지워져요')
    await ask.getByRole('button', { name: '그대로 두기' }).click()
    await expect(ask).toBeHidden()
    expect(await mine()).toHaveLength(1)
    await dialog(page, title).getByRole('button', { name: '삭제', exact: true }).click()
    await dialog(page, `${name}을(를) 삭제할까요?`).getByRole('button', { name: '삭제', exact: true }).click()
    await expect(dialog(page, title)).toBeHidden()
    expect(await mine()).toHaveLength(0)
    expect((await state(request)).incomeReceipts.filter((r) => r.itemId === made!.id)).toHaveLength(0)
    await expect(page.getByTestId(`reg-${made!.id}`)).toHaveCount(0)
  } finally {
    for (const x of await mine()) await api(request, 'DELETE', `/api/incomes/${x.id}`)
  }
})

test('the salary\'s actual amount: 확인됨 with the difference and the 여유 moving by it; a second one adds up through the list; each removed alone', async ({ page, request }) => {
  const st = await state(request)
  const pay = st.settings.netPay
  const { ym, k } = await freeMonth(request)
  const before = new Set(st.incomeReceipts.map((r) => r.id))
  const made = async () => (await state(request)).incomeReceipts.filter((r) => !before.has(r.id))
  const salary = row(page, 'salary')
  try {
    await openAt(page, ym, k)
    await expect(salary.locator('.mk.est')).toHaveCount(1)
    const left0 = await leftOver(page)
    const total0 = digits(await kpi(page, 'received').innerText())

    await salary.getByRole('button', { name: '월급 실제 금액 넣기' }).click()
    let d = dialog(page, '실제 금액 넣기 · 월급')
    // the amount starts at the expected one, the source at 직접 입력
    await expect(d.getByLabel('실제 금액')).toHaveValue(pay.toLocaleString('en-US'))
    await expect(d).toContainText('예상과 같아요')
    await expect(d.getByRole('button', { name: /^출처 / })).toContainText('직접 입력')
    await d.getByLabel('실제 금액').fill(String(pay + 12_345))
    await expect(d).toContainText('예상보다 +₩12,345')
    await expect(d).toContainText(`${monthKo(ym)} 여유 ${won(left0)} → ${won(left0 + 12_345)}`)
    await pick(d, '출처', '영수증')
    await d.getByLabel('메모').fill(MARK)
    await d.getByRole('button', { name: '저장', exact: true }).click()
    await expect(d).toBeHidden()
    const [r1] = await made()
    expect(r1).toMatchObject({ itemId: null, ym, amount: pay + 12_345, date: null, source: 'receipt', note: MARK })
    await expect(salary.locator('.mk.ok')).toHaveCount(1)
    await expect(salary).toContainText(won(pay + 12_345))
    // spec 022: the table's mark carries the difference (its label and drawn tooltip); the row no longer prints it
    await expect(salary.locator('.mk')).toHaveAttribute('aria-label', /12,345/)
    await expect(kpi(page, 'received')).toHaveText(won(total0 + 12_345))
    expect(await leftOver(page), 'the 여유 moves by the difference').toBe(left0 + 12_345)

    // a second one: the row opens the month's list; 추가 starts at nothing missing (₩0) and counts the first one
    await salary.getByRole('button', { name: '월급 실제 금액 고치기' }).click()
    const listTitle = `월급 · ${monthKo(ym)} 받은 금액`
    let list = dialog(page, listTitle)
    await expect(list.getByTestId('receipt-list').getByRole('listitem')).toHaveCount(1)
    await expect(list.getByTestId('receipt-list')).toContainText(`날짜 없음`)
    await expect(list.getByTestId('receipt-list')).toContainText(`영수증 · ${MARK}`)
    await list.getByRole('button', { name: '추가', exact: true }).click()
    d = dialog(page, '실제 금액 넣기 · 월급')
    await expect(d.getByLabel('실제 금액')).toHaveValue('0')
    await expect(d).toContainText(`이 달에 적은 다른 금액 ${won(pay + 12_345)}와 합해요`)
    await d.getByLabel('실제 금액').fill('5000')
    await expect(d).toContainText('예상보다 +₩17,345')
    await d.getByRole('button', { name: '저장', exact: true }).click()
    // saved from the list, it goes back to the list, now with both and their sum
    list = dialog(page, listTitle)
    await expect(list.getByTestId('receipt-list').getByRole('listitem')).toHaveCount(2)
    await expect(list.getByTestId('receipt-sum')).toContainText(won(pay + 17_345))
    await list.getByRole('button', { name: '닫기', exact: true }).last().click()
    await expect(list).toBeHidden()
    await expect(salary).toContainText(won(pay + 17_345))
    expect(await leftOver(page)).toBe(left0 + 17_345)

    // one of the two removed alone ("이 금액 지우기"); the last one left reads "아직 안 들어옴" and puts the line back to 예상
    await salary.getByRole('button', { name: '월급 실제 금액 고치기' }).click()
    await dialog(page, listTitle).getByRole('button', { name: '₩5,000 고치기' }).click()
    d = dialog(page, '실제 금액 고치기 · 월급')
    await d.getByRole('button', { name: '이 금액 지우기' }).click()
    await expect(dialog(page, listTitle).getByTestId('receipt-list').getByRole('listitem')).toHaveCount(1)
    await dialog(page, listTitle).getByRole('button', { name: `${won(pay + 12_345)} 고치기` }).click()
    d = dialog(page, '실제 금액 고치기 · 월급')
    await expect(d.getByLabel('메모')).toHaveValue(MARK)
    await d.getByRole('button', { name: '아직 안 들어옴' }).click()
    await expect(d).toBeHidden()
    await expect(dialog(page, listTitle)).toHaveCount(0)
    expect(await made()).toHaveLength(0)
    await expect(salary.locator('.mk.est')).toHaveCount(1)
    expect(await leftOver(page)).toBe(left0)
  } finally {
    for (const x of await made()) await api(request, 'DELETE', `/api/income-receipts/${x.id}`)
  }
})

test('receipts written the old way — two in a month, no date, no source — read back the same; an empty amount is refused', async ({ page, request }) => {
  const st = await state(request)
  const { ym, k } = await freeMonth(request)
  const ids: string[] = []
  try {
    for (const amount of [1_000_000, 2_345_678]) {
      const res = await api(request, 'POST', '/api/income-receipts', { itemId: null, ym, amount, date: null, note: `${MARK}-old` })
      expect(res.status).toBe(201)
      ids.push((res.json as Receipt).id)
    }
    const saved = (await state(request)).incomeReceipts.filter((r) => ids.includes(r.id))
    expect(saved.map((r) => [r.amount, r.date, r.source])).toEqual([[1_000_000, null, 'manual'], [2_345_678, null, 'manual']])
    await openAt(page, ym, k)
    const salary = row(page, 'salary')
    await expect(salary).toContainText(won(3_345_678))
    await expect(salary.locator('.mk.ok')).toHaveCount(1)
    await salary.getByRole('button', { name: '월급 실제 금액 고치기' }).click()
    const list = dialog(page, `월급 · ${monthKo(ym)} 받은 금액`)
    await expect(list.getByTestId('receipt-list').getByRole('listitem')).toHaveCount(2)
    for (const li of await list.getByTestId('receipt-list').getByRole('listitem').all()) {
      await expect(li).toContainText('날짜 없음')
      await expect(li).toContainText(`직접 입력 · ${MARK}-old`)
    }
    await expect(list.getByTestId('receipt-sum')).toContainText(won(3_345_678))
    await list.getByRole('button', { name: `${won(1_000_000)} 고치기` }).click()
    const d = dialog(page, '실제 금액 고치기 · 월급')
    await expect(d.getByLabel('실제 금액')).toHaveValue('1,000,000')
    await expect(d.getByRole('button', { name: /^출처 / })).toContainText('직접 입력')
    await expect(d).toContainText(`이 달에 적은 다른 금액 ${won(2_345_678)}와 합해요`)
    await expect(d.getByRole('button', { name: '이 금액 지우기' })).toBeVisible()
    // emptied: refused with the old message, nothing sent
    let writes = 0
    page.on('request', (r) => { if (r.method() !== 'GET' && r.url().includes('/api/income-receipts')) writes++ })
    await d.getByLabel('실제 금액').fill('')
    await d.getByRole('button', { name: '저장', exact: true }).click()
    await expect(d.getByRole('alert')).toHaveText('금액을 적어 주세요')
    expect(writes).toBe(0)
    await d.getByRole('button', { name: '취소', exact: true }).click()
    await expect(d).toBeHidden()
    expect((await state(request)).incomeReceipts.filter((r) => ids.includes(r.id))).toEqual(saved)
    expect(st.settings.netPay).toBeGreaterThanOrEqual(0)
  } finally {
    for (const id of ids) await api(request, 'DELETE', `/api/income-receipts/${id}`)
  }
})

test('other income: written for today, it adds to the month and to its 여유; edited; deleted after the question', async ({ page, request }) => {
  const name = `${MARK}-ex`
  const mine = async () => (await state(request)).incomeExtras.filter((x) => x.name.startsWith(name))
  try {
    const home0 = await homeLeftOver(page)
    await openIncome(page)
    const total0 = digits(await kpi(page, 'received').innerText())
    const left0 = await leftOver(page)
    expect(left0).toBe(home0)
    await page.getByRole('button', { name: '기타 수입', exact: true }).first().click()
    let d = dialog(page, '기타 수입 적기')
    await d.getByLabel('이름').fill(name)
    await d.getByLabel('받은 금액').fill('45000')
    await d.getByRole('button', { name: '저장', exact: true }).click()
    await expect(d).toBeHidden()
    const [made] = await mine()
    expect(made).toMatchObject({ name, amount: 45_000, date: todayKst() })
    const line = page.getByTestId(`inc-extra-${made!.id}`)
    await expect(line).toContainText(name)
    await expect(line).toContainText('기타')
    await expect(line).toContainText('한 번 들어온 돈')
    await expect(kpi(page, 'received')).toHaveText(won(total0 + 45_000))
    expect(await leftOver(page)).toBe(left0 + 45_000)
    expect(await homeLeftOver(page)).toBe(home0 + 45_000)
    await openIncome(page)
    await line.getByRole('button', { name: `${name} 고치기` }).click()
    d = dialog(page, '기타 수입 수정')
    await expect(d.getByLabel('이름')).toHaveValue(name)
    await d.getByLabel('받은 금액').fill('46000')
    await d.getByRole('button', { name: '저장', exact: true }).click()
    await expect(d).toBeHidden()
    expect((await mine())[0]).toMatchObject({ amount: 46_000 })
    await expect(kpi(page, 'received')).toHaveText(won(total0 + 46_000))
    await line.getByRole('button', { name: `${name} 고치기` }).click()
    await dialog(page, '기타 수입 수정').getByRole('button', { name: '삭제', exact: true }).click()
    await dialog(page, `${name}을(를) 삭제할까요?`).getByRole('button', { name: '삭제', exact: true }).click()
    await expect(dialog(page, '기타 수입 수정')).toBeHidden()
    expect(await mine()).toHaveLength(0)
    await expect(kpi(page, 'received')).toHaveText(won(total0))
  } finally {
    for (const x of await mine()) await api(request, 'DELETE', `/api/income-extras/${x.id}`)
  }
})

// was rc1-calc.spec.ts A-46 (review 6 finding 1): the pay day in 수입 › 월급 고치기 moves a pay month's dates.
test('(A-46) 월급: the amount saved and read back; under a pay basis a changed pay day is asked first — cancelled, nothing is saved and the dialog keeps what was typed; the calendar basis is not asked', async ({ page, request }) => {
  const s0 = (await state(request)).settings
  const prefs = (await state(request)).preferences
  const pay0 = Number(s0.netPay)
  const ask = dialog(page, '달의 기준을 바꿀까요?')
  const saved = async () => { const x = (await state(request)).settings; return [Number(x.netPay), x.payDay] }
  async function open() {
    await tab(page, '정기 수입')
    await page.getByTestId('reg-salary').getByRole('button', { name: '월급 고치기' }).click()
    return dialog(page, '월급')
  }
  const save = (d: Locator) => d.getByRole('button', { name: '저장', exact: true }).click()
  try {
    expect((await api(request, 'PUT', '/api/preferences', { ...prefs, dateFormat: 'iso', language: 'ko' })).status).toBe(200)
    expect((await api(request, 'PUT', '/api/settings', { ...s0, payDay: 10, transferDay: 11, billingDay: 14, payShift: 'none', monthBasis: 'pay', monthBasisCardId: null, monthNaming: 'auto' })).status).toBe(200)
    await openIncome(page)
    // the amount alone: no question
    let d = await open()
    await expect(d.getByRole('button', { name: /^월급일 / })).toContainText('10일')
    await d.getByLabel('월 실수령 (예상 금액)').fill(String(pay0 + 1_000))
    await save(d)
    await expect(d).toBeHidden()
    await expect(ask).toHaveCount(0)
    expect(await saved()).toEqual([pay0 + 1_000, 10])
    await expect(page.getByTestId('reg-salary')).toContainText(won(pay0 + 1_000))
    // the pay day: asked; cancelled, nothing saved, the dialog keeps what was typed
    d = await open()
    await d.getByLabel('월 실수령 (예상 금액)').fill(String(pay0 + 2_000))
    await pick(d, '월급일', '20일')
    await save(d)
    await expect(ask).toContainText('달 이름은 그대로이고, 그 달이 가리키는 날짜가 바뀌어요.')
    await expect(ask.getByTestId('month-ask')).toContainText(/지금 이번 달\s*\d{4}\.\d{2} · \d{2}-10~\d{2}-09/)
    await expect(ask.getByTestId('month-ask')).toContainText(/바꾼 뒤 이번 달\s*\d{4}\.\d{2} · \d{2}-20~\d{2}-19/)
    await ask.getByRole('button', { name: '취소', exact: true }).click()
    await expect(ask).toBeHidden()
    expect(await saved()).toEqual([pay0 + 1_000, 10])
    await expect(d.getByLabel('월 실수령 (예상 금액)')).toHaveValue((pay0 + 2_000).toLocaleString('en-US'))
    await expect(d.getByRole('button', { name: /^월급일 / })).toContainText('20일')
    // confirmed: both saved with one request
    await save(d)
    const put = page.waitForResponse((r) => r.request().method() === 'PUT' && new URL(r.url()).pathname === '/api/settings')
    await ask.getByRole('button', { name: '바꾸기', exact: true }).click()
    expect((await put).ok()).toBe(true)
    await expect(ask).toBeHidden()
    await expect(d).toBeHidden()
    expect(await saved()).toEqual([pay0 + 2_000, 20])
    await expect(page.getByTestId('reg-salary')).toContainText('매달 20일')

    // the calendar basis: saved without a question; the old amount saved back and read back
    expect((await api(request, 'PUT', '/api/settings', { ...s0, payDay: 20, payShift: 'none', monthBasis: 'calendar', monthBasisCardId: null })).status).toBe(200)
    await openIncome(page)
    d = await open()
    await pick(d, '월급일', '10일')
    await d.getByLabel('월 실수령 (예상 금액)').fill(String(pay0))
    await save(d)
    await expect(d).toBeHidden()
    await expect(ask).toHaveCount(0)
    expect(await saved()).toEqual([pay0, 10])
    await expect(page.getByTestId('reg-salary')).toContainText(won(pay0))
    await expect(page.getByTestId('reg-salary')).toContainText('매달 10일')
  } finally {
    expect((await api(request, 'PUT', '/api/settings', s0)).status).toBe(200)
    await api(request, 'PUT', '/api/preferences', prefs)
  }
})

// was rc1-calc.spec.ts A-47 (review 6 finding 3): the list names the month that really counts a yearly income next.
test('(A-47) a yearly income\'s "다음" is the month whose period holds its date — a pay basis of the 25th puts the 28th in the next month; the calendar basis the month of its number', async ({ page, request }) => {
  const st = await state(request)
  const s0 = st.settings
  const prefs = st.preferences
  const now = new Date(kst().slice(0, 10) + 'T00:00:00')
  const t = new Date(now.getFullYear(), now.getMonth() + (now.getDate() >= 25 ? 1 : 0), 1)
  const after = new Date(t.getFullYear(), t.getMonth() + 1, 1)
  const word = (d: Date) => `다음: ${d.getFullYear()}년 ${d.getMonth() + 1}월`
  const name = `${MARK}-yearly`
  const made = await api(request, 'POST', '/api/incomes', { name, cycle: 'yearly', month: t.getMonth() + 1, day: 28, amount: 400_000, note: '' })
  expect(made.status).toBe(201)
  const id = (made.json as { id: string }).id
  try {
    expect((await api(request, 'PUT', '/api/preferences', { ...prefs, language: 'ko' })).status).toBe(200)
    expect((await api(request, 'PUT', '/api/settings', { ...s0, payDay: 25, payShift: 'none', monthBasis: 'pay', monthBasisCardId: null, monthNaming: 'auto' })).status).toBe(200)
    await openIncome(page)
    await expect(monthHead(page)).toHaveText(`${t.getMonth() + 1}월 합계`)
    await expect(page.getByTestId('income-month')).not.toContainText(name)
    await tab(page, '정기 수입')
    await expect(page.getByTestId(`reg-${id}`)).toContainText(word(after))
    await expect(page.getByTestId(`reg-${id}`)).not.toContainText(word(t))
    expect((await api(request, 'PUT', '/api/settings', { ...s0, payDay: 25, payShift: 'none', monthBasis: 'calendar', monthBasisCardId: null })).status).toBe(200)
    await openIncome(page)
    await tab(page, '받은 돈')
    await expect(monthHead(page)).toHaveText(`${now.getMonth() + 1}월 합계`)
    await tab(page, '정기 수입')
    await expect(page.getByTestId(`reg-${id}`)).toContainText(word(t))
  } finally {
    await api(request, 'DELETE', `/api/incomes/${id}`)
    expect((await api(request, 'PUT', '/api/settings', s0)).status).toBe(200)
    await api(request, 'PUT', '/api/preferences', prefs)
  }
})

test('the memo is a default field in every dialog: always shown, several lines, saved and read back as typed', async ({ page, request }) => {
  const name = `${MARK}-memo`
  const memo = `${MARK} first line\nsecond line`
  const mine = async () => (await state(request)).incomes.filter((x) => x.name === name)
  const isArea = (l: Locator) => l.evaluate((e) => e.tagName === 'TEXTAREA')
  try {
    await openIncome(page)
    // 수입 추가: the memo is a textarea from the start, no "+ 메모" to open first
    await page.getByRole('button', { name: '수입 추가' }).first().click()
    let d = dialog(page, '수입 추가')
    await expect(d.getByLabel('메모')).toBeVisible()
    expect(await isArea(d.getByLabel('메모'))).toBe(true)
    await d.getByLabel('이름').fill(name)
    await d.getByLabel('예상 금액').fill('10000')
    await d.getByLabel('메모').fill(memo)
    await d.getByRole('button', { name: '저장', exact: true }).click()
    await expect(d).toBeHidden()
    const [made] = await mine()
    expect(made!.note).toBe(memo)
    await tab(page, '정기 수입')
    await page.getByRole('button', { name: `${name} 고치기` }).click()
    d = dialog(page, `수입 수정 · ${name}`)
    await expect(d.getByLabel('메모')).toHaveValue(memo)
    await d.getByRole('button', { name: '취소', exact: true }).click()
    await tab(page, '받은 돈')

    // the actual-amount dialog
    await row(page, made!.id).getByRole('button', { name: `${name} 실제 금액 넣기` }).click()
    d = dialog(page, `실제 금액 넣기 · ${name}`)
    expect(await isArea(d.getByLabel('메모'))).toBe(true)
    await d.getByLabel('메모').fill(memo)
    await d.getByRole('button', { name: '저장', exact: true }).click()
    await expect(d).toBeHidden()
    const rc = (await state(request)).incomeReceipts.filter((r) => r.itemId === made!.id)
    expect(rc.map((r) => r.note)).toEqual([memo])

    // 기타 수입
    await page.getByRole('button', { name: '기타 수입', exact: true }).first().click()
    d = dialog(page, '기타 수입 적기')
    await expect(d.getByLabel('메모')).toBeVisible()
    expect(await isArea(d.getByLabel('메모'))).toBe(true)
    await d.getByRole('button', { name: '취소', exact: true }).click()
    await expect(d).toBeHidden()
  } finally {
    for (const x of await mine()) await api(request, 'DELETE', `/api/incomes/${x.id}`)
  }
})

test('on a phone, choosing 해마다 moves nothing: the month comes beside the day, the fields under it and the save button stay', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openIncome(page)
  await page.getByRole('button', { name: '수입 추가' }).first().click()
  const d = dialog(page, '수입 추가')
  const at = async () => Promise.all([
    d.getByRole('button', { name: '해마다', exact: true }),
    d.getByRole('button', { name: /^들어오는 날 / }),
    d.getByLabel('예상 금액'),
    d.getByLabel('메모'),
    d.getByRole('button', { name: '저장', exact: true }),
  ].map(async (l) => { const b = (await l.boundingBox())!; return [Math.round(b.x), Math.round(b.y)] }))
  const before = await at()
  await d.getByRole('button', { name: '해마다', exact: true }).click()
  await expect(d.getByRole('button', { name: /^들어오는 달 / })).toBeVisible()
  expect(await at()).toEqual(before)
  const day = (await d.getByRole('button', { name: /^들어오는 날 / }).boundingBox())!
  const mon = (await d.getByRole('button', { name: /^들어오는 달 / }).boundingBox())!
  expect(Math.round(mon.y), 'the month beside the day').toBe(Math.round(day.y))
  await expect(d.getByRole('button', { name: '저장', exact: true })).toBeInViewport()
  await d.getByRole('button', { name: '취소', exact: true }).click()
})
