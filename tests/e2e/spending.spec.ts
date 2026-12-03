// spec 011 W-4 to W-6 (V-6 shell and preservation part, the 일반 and 할부 tabs, V-7 phone width): the 지출 menu, its three tabs and addresses,
// the month's reflection card, and what the subscription editor of 0.1.4 accepted, saved and read back on
// the 구독 tab. Every spending or subscription made here carries the test mark and is removed by id in `finally`,
// then checked to be gone.
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { MARK as RUN, choose, deleteInSheet, fillDate, fld, go, grpOf, optionTexts, readDate, saveSheet, sheet } from './helpers'

const MARK = `${RUN}-sp`

async function api(request: APIRequestContext, method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, data?: unknown) {
  const base = test.info().project.use.baseURL!
  const r = await request.fetch(path, { method, data, headers: { origin: base } })
  return { status: r.status(), json: await r.json().catch(() => null) }
}
type Sub = { id: string; name: string; amount: number; currency: string; vat: number; status: string; cycle: string; plan: string; note?: string }
type Change = { id: string; subId: string; effective: string | null; to: Record<string, unknown>; note: string }
type Spend = { id: string; name: string }
type State = { subscriptions: Sub[]; planChanges: Change[]; spendings: Spend[]; preferences: Record<string, unknown>; settings: { billingDay: number; payDay: number; payShift?: string; monthBasis?: string } }
const state = async (request: APIRequestContext) => (await api(request, 'GET', '/api/state')).json as State

/** This month in Korea (the page's own "today"). */
const thisYm = () => new Date().toLocaleString('sv', { timeZone: 'Asia/Seoul' }).slice(0, 7)

/**
 * The month a card bill counts in (spec 018 S-5): the month of the last pay day strictly before its date — the pay that
 * pays it. Worked out here for calendar months with no weekend rule on the pay day, which is what the seed leaves;
 * `plainPay` says whether the settings are so, and the tests that use this check it first.
 */
function cardYm(date: string, payDay: number) {
  const [y, m, d] = [Number(date.slice(0, 4)), Number(date.slice(5, 7)), Number(date.slice(8, 10))]
  const pay = Math.min(payDay, new Date(Date.UTC(y, m, 0)).getUTCDate())
  return d > pay ? date.slice(0, 7) : ymAdd(date.slice(0, 7), -1)
}
const plainPay = (s: { payShift?: string; monthBasis?: string }) => (s.payShift ?? 'none') === 'none' && (s.monthBasis ?? 'calendar') === 'calendar'

/** A one-off spending in this month: lump sum, one round, `left`. */
const lump = (name: string, amount: number, payBy: 'salary' | 'card' | 'subs') => ({
  name, note: '', category: '생활', bought: `${thisYm()}-05`, amount, currency: 'KRW', fxRate: null, fxBuffer: null,
  how: 'lump', payBy, count: 1, fee: 0, interval: null, cancelled: false,
  rounds: [{ no: 1, date: `${thisYm()}-28`, amount, state: 'left', edited: false }],
})
/** Make spendings, run the check, always remove them by id and verify they are gone. */
async function withSpendings(request: APIRequestContext, bodies: { name: string }[], run: (ids: string[]) => Promise<void>) {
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
const digits = (s: string) => {
  const n = Number(s.replace(/[^\d]/g, ''))
  return /[−-]/.test(s.split('₩')[0] ?? '') ? -n : n
}
// spec 022 R-4: the month's reflection card is the aside's "이 돈이 나가는 곳": three rows, in the same order as the card's
// three columns before (여유에서 빠지는 돈 · 구독 이체에 더하는 돈 · N월 여유), each a kit PanelRow (.mkrow: name, line, amount)
const card = (page: Page) => page.getByTestId('spend-goes')
const col = (page: Page, i: number) => card(page).locator('.mkrow').nth(i)
const big = async (page: Page, i: number) => digits(await col(page, i).locator('.am b.num').first().innerText())
/** The amounts written in a row's line (`일반 ₩1, 할부 ₩2`; `구독 통장 이체 ₩1 → ₩2 · …`), in order. */
const lineAmounts = async (page: Page, i: number) => ((await col(page, i).locator('.nm small').innerText()).match(/₩[\d,]+/g) ?? []).map(digits)
/** A view of the 구독 tab (spec 022: a segmented control 구독 보기, was a tab list). */
const subView = (page: Page, name: string) => page.getByRole('group', { name: '구독 보기' }).getByRole('button', { name: new RegExp(`^${name}`) })

test('(S-1) the menu is 지출 with the receipt icon; three tabs with their own addresses; the title and breadcrumb follow the tab', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const side = page.locator('aside.side')
  const link = side.getByRole('link', { name: '지출' })
  await expect(link).toBeVisible()
  await expect(side.getByRole('link', { name: '구독' })).toHaveCount(0)
  await expect(link.locator('svg path').first()).toHaveAttribute('d', /^M4\.5 5h15/) // the design's menu icon (spec 022 R-3: m-spend)
  await link.click()
  await expect(page).toHaveURL(/\/spend\/general$/) // the menu entry opens 일반
  await expect(page.locator('main h1').first()).toHaveText('지출')
  // spec 022 removed the desktop breadcrumb bar: the tab is said by the tab list and the address
  await expect(link).toHaveAttribute('aria-current', 'page')
  const tabs = page.getByRole('tablist', { name: '지출 종류' })
  await expect(tabs.getByRole('tab')).toHaveText([/^일반\s*\d+$/, /^할부\s*\d+$/, /^구독\s*\d+$/])
  await expect(tabs.getByRole('tab', { name: /^일반/ })).toHaveAttribute('aria-selected', 'true')
  // the add button follows the tab and opens its editor (W-7)
  await expect(page.getByRole('button', { name: '지출 추가', exact: true })).toBeEnabled()
  await tabs.getByRole('tab', { name: /^할부/ }).click()
  await expect(page).toHaveURL(/\/spend\/inst$/)
  await expect(page.getByRole('button', { name: '할부 추가', exact: true })).toBeEnabled()
  await tabs.getByRole('tab', { name: /^구독/ }).click()
  await expect(page).toHaveURL(/\/spend\/subs$/)
  await expect(page.getByRole('button', { name: '구독 추가', exact: true })).toBeEnabled()
  // an unknown tab falls back to 일반; #spend alone is 일반 (old addresses, spec 012 S-2)
  await page.goto('/#spend')
  await expect(tabs.getByRole('tab', { name: /^일반/ })).toHaveAttribute('aria-selected', 'true')
  await page.goto('/#spend/nope')
  await expect(tabs.getByRole('tab', { name: /^일반/ })).toHaveAttribute('aria-selected', 'true')
})

test('(S-1, spec 012 S-2) #subs is the 지출 page on the 구독 tab at /spend/subs; #subs?add and #spend/subs?add open the add editor', async ({ page }) => {
  await page.goto('/#subs')
  const tabs = page.getByRole('tablist', { name: '지출 종류' })
  await expect(tabs.getByRole('tab', { name: /^구독/ })).toHaveAttribute('aria-selected', 'true')
  await expect(page).toHaveURL(/\/spend\/subs$/)
  await expect(page.locator('main h1').first()).toHaveText('지출')
  for (const [from, to] of [['#subs?add', /\/spend\/subs$/], ['#spend/subs?add', /\/spend\/subs$/]] as const) {
    await page.goto('/')
    await page.getByTestId('home-summary').waitFor()
    await page.evaluate((h) => { location.hash = h }, from)
    await expect(sheet(page, '구독 추가')).toBeVisible()
    await expect(page).toHaveURL(to)
    await page.getByRole('button', { name: '취소', exact: true }).click()
    await expect(sheet(page, '구독 추가')).toBeHidden()
  }
})

test('(S-1, V-6) the 구독 tab keeps the four views and the summary of the old page', async ({ page }) => {
  await go(page, 'subs')
  for (const name of ['목록', '전환 미리보기', '변경 일정', '이체액 계산']) await expect(subView(page, name)).toBeVisible()
  await expect(page.getByLabel('구독 요약')).toBeVisible()
  // CSV 내보내기 was 준비 중 until rc.1; since spec 013 S-17 it is a working button (tests/e2e/rc2.spec.ts reads the file);
  // spec 022: the page head's icon button, named by the tab it exports
  await expect(page.getByRole('button', { name: '구독 CSV로 내보내기', exact: true })).toHaveCount(1)
  await expect(page.getByRole('button', { name: '구독 CSV로 내보내기', exact: true })).toBeEnabled()
})

test('(S-5) the reflection card: a salary-account one-off comes off the remainder; a subscription-account one-off adds to the transfer', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/spend/general')
  await expect(card(page)).toBeVisible()
  // spec 022 R-4: the card is titled 이 돈이 나가는 곳 and follows the page's month picker (the month title and the ⓘ text went)
  await expect(card(page).getByRole('heading', { level: 2 })).toHaveText('이 돈이 나가는 곳')
  await expect(col(page, 0)).toContainText('여유에서 빠지는 돈')
  await expect(col(page, 1)).toContainText('구독 이체에 더하는 돈')
  await expect(col(page, 2)).toContainText(/\d+월 여유/)
  const out0 = await big(page, 0), add0 = await big(page, 1)
  const gen0 = (await lineAmounts(page, 0))[0]!
  await withSpendings(request, [lump(`${MARK}-sal`, 12_340, 'salary'), lump(`${MARK}-card`, 4_560, 'card'), lump(`${MARK}-subs`, 500_000, 'subs')], async () => {
    await page.reload()
    await expect(card(page)).toBeVisible()
    expect(await big(page, 0), 'remainder line: salary + card lumps').toBe(out0 + 12_340 + 4_560)
    expect((await lineAmounts(page, 0))[0], 'the 일반 share').toBe(gen0 + 12_340 + 4_560)
    expect(await big(page, 1), 'transfer line: the subscription-account lump').toBe(add0 + 500_000)
    const t = await lineAmounts(page, 1)
    expect(t).toHaveLength(2)
    expect(t[1]! - t[0]!, 'before → after moves by the amount, up to the rounding unit').toBeGreaterThanOrEqual(400_000)
    expect(t[1]! - t[0]!).toBeLessThanOrEqual(600_000)
    await expect(col(page, 1)).toContainText(`${MARK}-subs 1건`)
    // the same on the other tabs: the card is above all three
    for (const tab of ['inst', 'subs']) { await page.goto(`/spend/${tab}`); await expect(card(page)).toBeVisible() }
  })
})

test('(S-5) a negative remainder says 모자라요, keeps other amounts, and links to the pay split; without the spending the month is as before', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/spend/general')
  await expect(card(page)).toBeVisible()
  const rem0 = await big(page, 2) // the month without our spending (it may already be short on a used test account)
  await withSpendings(request, [lump(`${MARK}-over`, 900_000_000, 'salary')], async () => {
    await page.reload()
    const rem = col(page, 2)
    await expect(rem.locator('.am b.num')).toContainText('−₩')
    expect(await big(page, 2)).toBe(rem0 - 900_000_000)
    await expect(card(page).getByText('모자라요', { exact: true })).toBeVisible()
    await expect(rem).toContainText('다른 금액은 자동으로 바꾸지 않아요')
    // spec 022: the link goes to 자금 흐름 (월급 분배's address since spec 019) on the page's month
    const link = card(page).getByRole('link', { name: '월급 분배에서 조정 →' })
    await expect(link).toHaveAttribute('href', `/flow?ym=${thisYm()}`)
    await link.click()
    await expect(page).toHaveURL(/\/flow\?ym=\d{4}-\d{2}$/)
  })
  // gone again (after a reload: the page's data is the server's): the remainder is what it was
  await page.goto('/spend/general')
  await page.reload()
  expect(await big(page, 2)).toBe(rem0)
})

test('(S-5) two subscription-account spendings with the same name count as two items', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await withSpendings(request, [lump(`${MARK}-dup`, 11_000, 'subs'), lump(`${MARK}-dup`, 22_000, 'subs')], async () => {
    await page.goto('/spend/general')
    await page.reload()
    await expect(col(page, 1)).toContainText(`${MARK}-dup 외 1건`)
  })
})

// ---------- the 일반 tab (W-5, S-6, S-7) ----------
const kstDay = (plus = 0) => {
  const d = new Date(`${new Date().toLocaleString('sv', { timeZone: 'Asia/Seoul' }).slice(0, 10)}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + plus)
  return d.toISOString().slice(0, 10)
}
interface G { key: string; cat: string; bought: string; amount: number; currency?: 'KRW' | 'USD'; payBy: 'card' | 'salary' | 'subs'; date: string; krw: number; state?: 'left' | 'paid'; cancelled?: boolean; note?: string; suffix?: string }
const gBody = (name: string, g: G) => ({
  name, note: g.note ?? '', category: g.cat, bought: g.bought, amount: g.amount, currency: g.currency ?? 'KRW', fxRate: g.currency === 'USD' ? 1380 : null, fxBuffer: g.currency === 'USD' ? 3 : null,
  how: 'lump', payBy: g.payBy, count: 1, fee: 0, interval: null, cancelled: g.cancelled ?? false,
  rounds: [{ no: 1, date: g.date, amount: g.krw, state: g.state ?? 'left', edited: false }],
})
const mdOf = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
const monthOf = (d: string) => `${Number(d.slice(5, 7))}월`
const GCAT = `${MARK}-cat`
/** Five lump spendings: a card billed later (bought before today), a card bought after today, a paid salary one, a subscription-account USD one, a cancelled one. */
const gSet = (): Record<string, G> => ({
  bill: { key: 'bill', cat: GCAT, bought: kstDay(-3), amount: 159_000, payBy: 'card', date: kstDay(20), krw: 159_000, note: 'bill-note', suffix: `-${'가나다라마바사'.repeat(6)}` },
  plan: { key: 'plan', cat: '생활', bought: kstDay(3), amount: 248_000, payBy: 'card', date: kstDay(30), krw: 248_000 },
  paid: { key: 'paid', cat: '경조사', bought: kstDay(-1), amount: 100_000, payBy: 'salary', date: kstDay(-1), krw: 100_000, state: 'paid' },
  usd: { key: 'usd', cat: '도구', bought: kstDay(0), amount: 49.5, currency: 'USD', payBy: 'subs', date: kstDay(0), krw: 70_000 },
  off: { key: 'off', cat: '여가', bought: kstDay(-10), amount: 132_000, payBy: 'salary', date: kstDay(-10), krw: 132_000, cancelled: true },
})
// spec 022 R-4: the 일반 table is .sptbl (날짜 · 이름 · 예상 · 실제 · 반영 · 상태 · 수정); the three summary cards are .spkp .spk
// (head: title and "N건", then the amount); the list shows the picked month unless 보는 달 is 전체
const gRow = (page: Page, name: string) => page.locator('table.sptbl tbody tr', { hasText: name })
const gCards = (page: Page) => page.locator('.spkp .spk')
const firstWon = (s: string) => digits(s.match(/−?₩[\d,]+/)?.[0] ?? '')
const readK = async (page: Page) => {
  const k = async (i: number) => [firstWon(await gCards(page).nth(i).locator('.spkv').innerText()), digits(await gCards(page).nth(i).locator('.sch .hint').innerText())]
  const [[k1, k1n], [k2, k2n], [k3, k3n]] = [await k(0), await k(1), await k(2)]
  return { k1: k1!, k1n: k1n!, k2: k2!, k2n: k2n!, k3: k3!, k3n: k3n! }
}
/** A Dropdown (kit) by its title: its button is named "<title>: <value>". */
const dd = (page: Page, title: string) => page.getByRole('button', { name: new RegExp(`^${title}:`) })
/** 보는 달 → 전체: the whole list, as the tab showed it before spec 022 (the design shows the month first). */
const allMonths = async (page: Page, all = '전체', label = '보는 달') => page.getByRole('group', { name: label }).getByRole('button', { name: new RegExp(`^${all}`) }).click()
const segCounts = async (page: Page, labels: string[]) => Promise.all(labels.map(async (l) => digits(await page.getByRole('group', { name: '상태로 거르기' }).getByRole('button', { name: new RegExp(`^${l}`) }).innerText())))

test('(S-6, S-7) the 일반 tab: rows, states, 반영 text, filters, counts and the three cards come from the saved spendings', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const set = gSet()
  const names = Object.fromEntries(Object.values(set).map((g) => [g.key, `${MARK}-g${g.key}${g.suffix ?? ''}`]))
  const bodies = Object.values(set).map((g) => gBody(names[g.key]!, g))
  const ym = thisYm()
  await page.goto('/spend/general')
  await expect(gCards(page)).toHaveCount(3)
  await allMonths(page)
  const k0 = await readK(page)
  const labels = ['전체', '예정', '냄', '취소']
  const c0 = await segCounts(page, labels)
  const s0 = (await state(request)).settings
  const billingDay = s0.billingDay
  expect(plainPay(s0), 'calendar months and no weekend rule on the pay day').toBe(true)
  // the month that counts a spending (spec 018 S-5): a card bill with the pay day before it, the others by their date;
  // a card bill counted in another month than its date's says which month's allocation pays it
  const counted = (g: G) => (g.payBy === 'card' ? cardYm(g.date, s0.payDay) : g.date.slice(0, 7))
  const billed = (g: G) => `${mdOf(g.date)} 청구 · ${counted(g) === g.date.slice(0, 7) ? '여유에서' : `${monthOf(counted(g))} 분배에서 냄`}`
  await withSpendings(request, bodies as unknown as ReturnType<typeof lump>[], async () => {
    await page.reload()
    await expect(gCards(page)).toHaveCount(3)
    await allMonths(page)
    // sorted by payment date (the date it was bought: 결제일); the rows carry their state, their month and the reason, their amounts
    const order = await page.locator('table.sptbl tbody tr').evaluateAll((trs, m) => trs.map((t) => t.querySelector('b.spnm')?.textContent ?? '').filter((x) => x.startsWith(m)), `${MARK}-g`)
    expect(order, 'by payment date').toEqual(['off', 'bill', 'paid', 'usd', 'plan'].map((k) => names[k]))
    // spec 022 columns: 0 날짜 · 1 이름 (분류 · 결제 수단 · 메모 under it) · 2 예상 (원화, a foreign amount under it) · 3 실제 · 4 반영 · 5 상태
    const cells = async (k: string) => (await gRow(page, names[k]!).locator('td').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim())
    const bill = await cells('bill')
    expect(bill[0]).toBe(set.bill!.bought)
    expect(bill[1]).toContain('bill-note')
    expect(bill[1]).toContain(`${GCAT} · 카드 · 일시불`)
    expect(digits(bill[2]!)).toBe(159_000)
    expect(bill[2], 'a KRW spending has no foreign amount').not.toContain('KRW')
    expect(bill[3]).toBe('—')
    expect(bill[4]).toContain(monthOf(counted(set.bill!)))
    expect(bill[4]).toContain(billed(set.bill!))
    expect(bill[5]).toContain('청구 예정')
    const plan = await cells('plan')
    expect(plan[5], 'a card bought after today is only planned').toMatch(/예정$/)
    expect(plan[5]).not.toContain('청구 예정')
    expect(plan[4]).toContain(monthOf(counted(set.plan!)))
    expect(plan[4]).toContain(billed(set.plan!))
    const paid = await cells('paid')
    expect(paid[1]).toContain('경조사 · 급여 통장')
    expect(paid[4]).toContain(monthOf(set.paid!.date))
    expect(paid[4]).toContain('여유에서')
    // 냄: the round counts as confirmed at its amount (spec 022: the kit's mark 확인됨, the amount in 실제)
    expect(paid[5]).toBe('확인됨')
    expect(digits(paid[3]!)).toBe(100_000)
    const usd = await cells('usd')
    expect(usd[2]).toContain('USD 49.50')
    expect(digits(usd[2]!.split('USD')[0]!)).toBe(70_000)
    expect(usd[1]).toContain('도구 · 구독 통장')
    expect(usd[4]).toContain('구독 이체에')
    expect(usd[5]).toMatch(/예정$/)
    const off = await cells('off')
    expect(off[4]).toContain('반영 안 함')
    expect(off[4]).toMatch(/—/)
    expect(off[5]).toBe('취소')
    // the filters: counts move by what was added; a pick shows only its rows
    const c1 = await segCounts(page, labels)
    expect(c1.map((n, i) => n - c0[i]!), '전체 · 예정 · 냄 · 취소').toEqual([5, 3, 1, 1])
    const seg = page.getByRole('group', { name: '상태로 거르기' })
    const mine = (k: string) => gRow(page, names[k]!)
    await seg.getByRole('button', { name: /^예정/ }).click()
    await expect(mine('bill')).toBeVisible(); await expect(mine('plan')).toBeVisible(); await expect(mine('usd')).toBeVisible()
    await expect(mine('paid')).toHaveCount(0); await expect(mine('off')).toHaveCount(0)
    await seg.getByRole('button', { name: /^냄/ }).click()
    await expect(mine('paid')).toBeVisible(); await expect(mine('bill')).toHaveCount(0)
    await seg.getByRole('button', { name: /^취소/ }).click()
    await expect(mine('off')).toBeVisible(); await expect(mine('paid')).toHaveCount(0)
    await seg.getByRole('button', { name: /^전체/ }).click()
    await choose(dd(page, '결제 수단'), { label: '구독 통장' })
    await expect(mine('usd')).toBeVisible(); await expect(mine('bill')).toHaveCount(0); await expect(mine('paid')).toHaveCount(0)
    await choose(dd(page, '결제 수단'), { label: '카드' })
    await expect(mine('bill')).toBeVisible(); await expect(mine('plan')).toBeVisible(); await expect(mine('usd')).toHaveCount(0)
    await choose(dd(page, '결제 수단'), { label: '결제 수단 전체' })
    // the category list holds the categories that occur; one pick leaves that category's rows, and the count line follows
    expect(await optionTexts(dd(page, '분류'))).toEqual(expect.arrayContaining(['분류 전체', GCAT, '경조사', '도구', '여가']))
    await choose(dd(page, '분류'), { label: GCAT })
    await expect(mine('bill')).toBeVisible(); await expect(mine('plan')).toHaveCount(0)
    await expect(page.getByText(/^1건 · 결제일 순$/)).toBeVisible()
    // nothing left for the pick: the empty state of the canvas
    await seg.getByRole('button', { name: /^취소/ }).click()
    await expect(page.getByText('이 상태의 지출이 없어요')).toBeVisible()
    await expect(page.getByText(/^0건 · 결제일 순$/)).toBeVisible()
    await seg.getByRole('button', { name: /^전체/ }).click()
    await choose(dd(page, '분류'), { label: '분류 전체' })
    // the cards: each moves by what the saved spendings put on it (the month that counts the round decides)
    const k1 = await readK(page)
    const inMonth = Object.values(set).filter((g) => !g.cancelled && counted(g) === ym)
    const later = Object.values(set).filter((g) => !g.cancelled && g.state !== 'paid' && counted(g) > ym)
    const sum = (l: G[]) => l.reduce((a, g) => a + g.krw, 0)
    expect(k1.k1 - k0.k1, 'this month').toBe(sum(inMonth))
    expect(k1.k1n - k0.k1n).toBe(inMonth.length)
    expect(k1.k2 - k0.k2, 'upcoming: not paid, a later month').toBe(sum(later))
    expect(k1.k2n - k0.k2n).toBe(later.length)
    expect(k1.k3 - k0.k3, 'by method: all but the cancelled').toBe(sum(Object.values(set).filter((g) => !g.cancelled)))
    expect(k1.k3n - k0.k3n).toBe(4)
    await expect(gCards(page).nth(2)).toContainText('취소 제외')
    await expect(gCards(page).nth(2).getByRole('group')).toHaveAttribute('aria-label', /^카드 ₩/)
    // the edit button opens the editor (W-7)
    await expect(page.getByRole('button', { name: `${names.bill} 수정` })).toBeEnabled()
    // the note under the list names the billing day and links to the 할부 tab
    await expect(page.locator('.spfoot')).toContainText(`카드는 청구일(매달 ${billingDay}일) 바로 앞 월급의 달이에요`)
    await page.locator('.spfoot').getByRole('link', { name: '할부' }).click()
    await expect(page).toHaveURL(/\/spend\/inst$/)
  })
  await page.goto('/spend/general')
  await page.reload()
  await allMonths(page)
  expect(await readK(page), 'the cards are what they were').toEqual(k0)
})

test('(S-7, V-7) the 일반 tab on the phone: a card list, the three cards stacked, no sideways scroll', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const set = gSet()
  const names = Object.fromEntries(Object.values(set).map((g) => [g.key, `${MARK}-g${g.key}${g.suffix ?? ''}`]))
  await withSpendings(request, Object.values(set).map((g) => gBody(names[g.key]!, g)) as unknown as ReturnType<typeof lump>[], async () => {
    await page.goto('/spend/general')
    await expect(gCards(page)).toHaveCount(3)
    await allMonths(page)
    await expect(page.locator('table.sptbl')).toBeHidden()
    // spec 022: the phone's card (.spcards .spc): name, date · method · month, the mark, 예상 and the actual
    const li = page.locator('.spcards .spc', { hasText: names.bill })
    await expect(li).toBeVisible()
    await expect(li).toContainText('카드 · 일시불')
    await expect(li).toContainText('예상 ₩159,000')
    await expect(page.locator('.spcards .spc', { hasText: names.off })).toContainText('취소')
    const w = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, c: document.documentElement.clientWidth }))
    expect(w.s, `scrollWidth ${w.s} > clientWidth ${w.c}`).toBeLessThanOrEqual(w.c)
    const boxes = await gCards(page).evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => [Math.round(r.left), Math.round(r.right)]))
    expect(new Set(boxes.map((b) => b[0])).size, 'one column').toBe(1)
  })
})

test('(S-10) the 일반 tab in English: filters, columns, states, the reason and the note', async ({ page, request }) => {
  const prefs = (await state(request)).preferences
  expect((await api(request, 'PUT', '/api/preferences', { ...prefs, language: 'en' })).status).toBe(200)
  const set = gSet()
  const names = Object.fromEntries(Object.values(set).map((g) => [g.key, `${MARK}-g${g.key}${g.suffix ?? ''}`]))
  const s0 = (await state(request)).settings
  expect(plainPay(s0), 'calendar months and no weekend rule on the pay day').toBe(true)
  // the month that counts the card bill (spec 018 S-5): when it is not the month of the bill's date, the row names it
  const billYm = cardYm(set.bill!.date, s0.payDay)
  const billMonth = new Date(Date.UTC(Number(billYm.slice(0, 4)), Number(billYm.slice(5, 7)) - 1, 1)).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })
  const billedEn = billYm === set.bill!.date.slice(0, 7) ? 'from left over' : `Paid from ${billMonth}'s allocation`
  try {
    await withSpendings(request, [set.bill!, set.off!].map((g) => gBody(names[g.key]!, g)) as unknown as ReturnType<typeof lump>[], async () => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/spend/general')
      await allMonths(page, 'All', 'Month shown')
      const seg = page.getByRole('group', { name: 'Filter by status' })
      await expect(seg.getByRole('button')).toHaveText([/^All\s*\d+$/, /^Planned\s*\d+$/, /^Paid\s*\d+$/, /^Cancelled\s*\d+$/])
      // spec 022 R-4: the design's columns (category and method under the name, the foreign amount under 예상)
      await expect(page.locator('table.sptbl thead th')).toHaveText(['Paid on', 'Name', 'Expected', 'Actual', 'Counted', 'Status', 'Edit'])
      const bill = gRow(page, names.bill!)
      await expect(bill).toContainText('Billing due')
      await expect(bill).toContainText('Card · lump sum')
      await expect(bill).toContainText(`Billed ${mdOf(set.bill!.date)} · ${billedEn}`)
      await expect(gRow(page, names.off!)).toContainText('Not counted')
      await expect(page.getByText(/^\d+ items · by payment date$/)).toBeVisible()
      await expect(page.locator('.spfoot')).toContainText('of each month')
      // a card bill counts in the month of the pay before it, also when the pay rule dates that pay in another month (spec 018 A-14; review 3 F-5)
      await expect(page.locator('.spfoot')).toContainText('For a card, that is the month of the pay before the bill')
      await expect(page.locator('.spfoot').getByRole('link', { name: 'Installments' })).toBeVisible()
    })
  } finally {
    await api(request, 'PUT', '/api/preferences', prefs)
  }
})

/** A status filter of the 구독 tab's list. */
const subStatus = (page: Page, name: string) => page.getByRole('group', { name: '상태로 거르기' }).getByRole('button', { name: new RegExp(`^${name}`) })

test('(review 3) the 구독 tab keeps its view and filter across a tab switch and Back', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/spend/subs')
  await page.getByRole('tablist').first().waitFor()
  await subView(page, '목록').click()
  await subStatus(page, '전체').click()
  await subView(page, '변경 일정').click()
  await page.getByRole('tablist', { name: '지출 종류' }).getByRole('tab', { name: /^일반/ }).click()
  await expect(page).toHaveURL(/\/spend\/general$/)
  await page.goBack()
  await expect(page).toHaveURL(/\/spend\/subs$/)
  await expect(subView(page, '변경 일정')).toHaveAttribute('aria-pressed', 'true')
  await subView(page, '목록').click()
  await expect(subStatus(page, '전체')).toHaveAttribute('aria-pressed', 'true')
})

// review 4: an editor opened on the 구독 tab closes when the tab is left (Back), and the tab's view and filter are kept.
for (const [what, view, open, title] of [
  ['subscription editor', '목록', '구독 추가', '구독 추가'],
  ['plan-change editor', '변경 일정', '플랜 전환 예약', '플랜 전환 예약'],
] as const) {
  test(`(review 4) the ${what} closes when the 구독 tab is left with Back; the view and filter are kept`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/spend/general')
    await page.getByRole('tablist').first().waitFor()
    await page.getByRole('tablist', { name: '지출 종류' }).getByRole('tab', { name: /^구독/ }).click()
    await subView(page, '목록').click()
    await subStatus(page, '전체').click()
    await subView(page, view).click()
    await page.getByRole('main').getByRole('button', { name: open, exact: true }).first().click()
    await expect(sheet(page, title)).toBeVisible()
    await page.goBack()
    await expect(page).toHaveURL(/\/spend\/general$/)
    await expect(sheet(page, title)).toBeHidden()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]')), 'focus is not left in a dialog').toBe(false)
    await page.getByRole('tablist', { name: '지출 종류' }).getByRole('tab', { name: /^구독/ }).click()
    await expect(subView(page, view)).toHaveAttribute('aria-pressed', 'true')
    await subView(page, '목록').click()
    await expect(subStatus(page, '전체')).toHaveAttribute('aria-pressed', 'true')
  })
}

test('(V-7) no sideways scroll at 390px on the three tabs, with a spending and its long name', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await withSpendings(request, [lump(`${MARK}-long-${'가나다라마바사'.repeat(6)}`, 700_000, 'subs')], async () => {
    for (const tab of ['general', 'inst', 'subs']) {
      await page.goto(`/spend/${tab}`)
      await expect(card(page)).toBeVisible()
      const w = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, c: document.documentElement.clientWidth }))
      expect(w.s, `${tab}: scrollWidth ${w.s} > clientWidth ${w.c}`).toBeLessThanOrEqual(w.c)
    }
    // the phone's bottom bar: 더보기 has the 지출 tile, which opens the 구독 tab
    await page.goto('/')
    await page.getByRole('navigation', { name: '메뉴' }).last().getByRole('button', { name: '더보기' }).click()
    await page.getByRole('dialog', { name: '더보기' }).getByRole('link', { name: '지출' }).click()
    await expect(page).toHaveURL(/\/spend\/subs$/)
    await expect(page.locator('main h1').first()).toHaveText('지출')
  })
})

test('(S-10) the page in English: title, tabs, the card and the add button', async ({ page, request }) => {
  const prefs = (await state(request)).preferences
  expect((await api(request, 'PUT', '/api/preferences', { ...prefs, language: 'en' })).status).toBe(200)
  try {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/spend/general')
    await expect(page.locator('main h1').first()).toHaveText('Spending')
    await expect(page.locator('aside.side').getByRole('link', { name: 'Spending' })).toBeVisible()
    // spec 022: no breadcrumb bar; the month's card is the aside's "Where this money goes"
    const tabs = page.getByRole('tablist', { name: 'Kinds of spending' })
    await expect(tabs.getByRole('tab')).toHaveText([/^One-off\s*\d+$/, /^Installments\s*\d+$/, /^Subscriptions\s*\d+$/])
    await expect(card(page).getByRole('heading', { name: 'Where this money goes' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Add spending', exact: true })).toBeEnabled()
    await tabs.getByRole('tab', { name: /^Subscriptions/ }).click()
    await expect(page.getByRole('button', { name: 'Add subscription' })).toBeEnabled()
  } finally {
    await api(request, 'PUT', '/api/preferences', prefs)
  }
})

// What the 0.1.4 subscription editor accepted and stored, saved again through the 구독 tab and read back
// from the server and from the editor: USD with VAT, yearly, a memo; 회사 지원; 해지; a plan change with no date.
test.describe('(V-6 preservation) the 구독 tab saves what the 0.1.4 editor saved', () => {
  test.afterEach(async ({ request }) => {
    const s = await state(request)
    for (const c of s.planChanges.filter((x) => s.subscriptions.some((u) => u.id === x.subId && u.name.startsWith(MARK)))) await api(request, 'DELETE', `/api/plan-changes/${c.id}`)
    for (const u of s.subscriptions.filter((x) => x.name.startsWith(MARK))) await api(request, 'DELETE', `/api/subscriptions/${u.id}`)
    const after = await state(request)
    expect(after.subscriptions.filter((x) => x.name.startsWith(MARK)), 'the test subscriptions are removed').toHaveLength(0)
    expect(after.planChanges.filter((x) => !after.subscriptions.some((u) => u.id === x.subId)), 'no orphan plan change').toHaveLength(0)
  })

  async function addSub(page: Page, name: string, step2: (s: ReturnType<typeof sheet>) => Promise<void>, step1?: (s: ReturnType<typeof sheet>) => Promise<void>) {
    await page.getByRole('main').getByRole('button', { name: '구독 추가' }).click()
    const s = sheet(page, '구독 추가')
    await s.getByLabel('서비스 이름').fill(name)
    await step1?.(s)
    await s.getByRole('button', { name: '다음' }).click()
    await step2(s)
    await fillDate(fld(s, '다음 결제일'), '2031-01-15')
    await saveSheet(page, '구독 추가')
  }
  const mine = async (request: APIRequestContext) => Object.fromEntries((await state(request)).subscriptions.filter((x) => x.name.startsWith(MARK)).map((x) => [x.name.replace(`${MARK}-`, ''), x]))

  test('USD + VAT, yearly, a memo; 회사 지원; 해지; read back from the server and from the editor', async ({ page, request }) => {
    await go(page, 'subs', '목록')
    await addSub(page, `${MARK}-usd`, async (s) => {
      await s.getByRole('button', { name: 'USD', exact: true }).click()
      await s.locator('#e-amount').fill('12.5')
      await s.getByLabel('VAT (%)').fill('10.5')
      await s.getByRole('group', { name: '결제 주기' }).getByRole('button', { name: '연간' }).click()
      // spec 022: the memo field is always shown (no "+ 메모 추가" step)
      await s.getByLabel(/^메모/).fill('연간 메모')
    })
    await addSub(page, `${MARK}-co`, async (s) => { await s.locator('#e-amount').fill('9,900') }, async (s) => { await s.getByRole('button', { name: '회사 지원', exact: true }).click() })
    await addSub(page, `${MARK}-off`, async (s) => { await s.locator('#e-amount').fill('5000') }, async (s) => { await s.getByRole('button', { name: '해지', exact: true }).click() })
    const got = await mine(request)
    expect(got.usd).toMatchObject({ amount: 12.5, currency: 'USD', vat: 10.5, cycle: 'yearly', note: '연간 메모' })
    expect(got.co).toMatchObject({ amount: 9900, currency: 'KRW', status: 'company' })
    expect(got.off).toMatchObject({ amount: 5000, status: 'cancelled' })
    // the list on the 구독 tab shows all three, and the editor shows what was saved
    await page.reload()
    await go(page, 'subs', '목록')
    await page.getByRole('button', { name: `${MARK}-usd 수정` }).click()
    const e = sheet(page, '구독 수정')
    await e.getByRole('button', { name: '다음' }).click()
    await expect(e.locator('#e-amount')).toHaveValue('12.5')
    await expect(e.getByLabel('VAT (%)')).toHaveValue('10.5')
    await expect(e.getByRole('group', { name: '결제 주기' }).getByRole('button', { name: '연간' })).toHaveAttribute('aria-pressed', 'true')
    await expect(e.getByLabel(/^메모/)).toHaveValue('연간 메모')
    expect(await readDate(fld(e, '다음 결제일'))).toBe('2031-01-15')
    await e.getByRole('button', { name: '취소', exact: true }).click()
    await expect(e).toBeHidden()
  })

  test('an undated plan change is saved and reads back as 날짜 미정', async ({ page, request }) => {
    const sub = (await api(request, 'POST', '/api/subscriptions', {
      name: `${MARK}-chg`, category: 'tool', plan: 'p', amount: 1000, currency: 'KRW', vat: 0, cycle: 'monthly', status: 'active', nextDate: '2031-01-15', path: 'direct', verified: false,
    })).json as Sub
    await go(page, 'subs', '변경 일정')
    await page.getByRole('main').getByRole('button', { name: '플랜 전환 예약' }).click()
    const s = sheet(page, '플랜 전환 예약')
    await choose(s.getByLabel('대상 구독'), { label: sub.name })
    await s.getByLabel('날짜 미정').check()
    await s.getByRole('button', { name: '다음' }).click()
    await s.getByLabel('새 금액').fill('2000')
    await saveSheet(page, '플랜 전환 예약')
    const made = (await state(request)).planChanges.filter((c) => c.subId === sub.id)
    expect(made).toHaveLength(1)
    expect(made[0]!.effective).toBeNull()
    expect(made[0]!.to).toEqual({ amount: 2000 })
    await page.reload()
    await go(page, 'subs', '변경 일정')
    await expect(page.locator('.spchg').filter({ hasText: sub.name }).getByText('미반영')).toBeVisible()
  })
})

// ---------- W-6: the 할부 tab ----------
const ymAdd = (ym: string, n: number) => { const d = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + n, 1)); return d.toISOString().slice(0, 7) }
const todayKst = () => new Date().toLocaleString('sv', { timeZone: 'Asia/Seoul' }).slice(0, 10)
type R = { no: number; date: string; amount: number; state: 'left' | 'paid' | 'merged'; edited: boolean }
type Inst = {
  id: string; name: string; cancelled: boolean; rounds: R[]
}
const rounds = (start: string, day: number, amounts: number[], paid = 0): R[] => amounts.map((amount, i) => ({ no: i + 1, date: `${ymAdd(start, i)}-${String(day).padStart(2, '0')}`, amount, state: i < paid ? 'paid' : 'left', edited: false }))
const instBody = (name: string, o: { how: 'installment' | 'split'; payBy: 'card' | 'salary'; amount: number; fee?: number; count: number; rounds: R[]; interval?: 'monthly' }) => ({
  name, note: '', category: '가전', bought: `${thisYm()}-05`, amount: o.amount, currency: 'KRW', fxRate: null, fxBuffer: null, how: o.how, payBy: o.payBy, count: o.count,
  fee: o.fee ?? 0, interval: o.how === 'split' ? (o.interval ?? 'monthly') : null, cancelled: false, rounds: o.rounds,
})
// spec 022 R-4: the 할부 tab is a list of cards (.spi: name, the how/next/method line, the round strip); "회차 보기" opens the
// card's detail in place (.spdet: the numbers as KvTiles, the rounds table, the notes) — before, a list and a detail pane
const instRows = (page: Page) => page.locator('.spdet .sptbl tbody tr')
const kv = (page: Page, name: string) => page.locator('.spdet .kv > div').filter({ has: page.locator('.k', { hasText: new RegExp(`^${name}$`) }) })
const kvv = async (page: Page, name: string) => digits(await kv(page, name).locator('.v').innerText())
const listItem = (page: Page, name: string) => page.locator('.spi').filter({ has: page.locator('b.spnm', { hasText: new RegExp(`^${name}$`) }) })
/** The card's round strip, named "<name> 회차, N회 중 M회 냄" (the list's "M/N회 냄" before). */
const strip = (page: Page, name: string) => listItem(page, name).locator('.rcells')
/** Open a card's detail (its 회차 보기), unless it is open. */
async function openInst(page: Page, name: string) {
  const b = listItem(page, name).locator('button[aria-expanded]')
  if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click()
  await expect(listItem(page, name).locator('.spdet')).toBeVisible()
}
const seg = (page: Page) => page.getByRole('group', { name: '상태로 거르기' })
const segCount = async (page: Page, name: string) => Number((await seg(page).getByRole('button', { name: new RegExp(`^${name}`) }).locator('.c').innerText()).trim())
// i names the card as before (0 left to pay, 1 this month's rounds, 2 fees); since spec 014 S-8 the rounds card comes first on the page
const KCARD_AT = [1, 0, 2]
const kcard = (page: Page, i: number) => page.locator('[data-testid="spend-inst"] .spkp .spk').nth(KCARD_AT[i]!)
const kval = async (page: Page, i: number) => firstWon(await kcard(page, i).locator('.spkv').innerText())
/** A round's state (the rounds table's 상태 column). */
const roundSt = (page: Page, re: RegExp) => instRows(page).locator('td:nth-child(5)', { hasText: re })

test('(S-4, S-6, S-7, V-6) the 할부 tab: list, filters, detail numbers, rounds table, KPIs; a round edited, marked paid, an early payoff, a cancel and turning it back on', async ({ page, request }) => {
  test.setTimeout(120_000) // one long story: four spendings, three editors, a cancel and a resume
  await page.setViewportSize({ width: 1440, height: 900 })
  const ym = thisYm()
  const nA = `${MARK}-ac`, nB = `${MARK}-nb`, nC = `${MARK}-dt`, nD = `${MARK}-tb`
  await page.goto('/spend/inst')
  await expect(card(page)).toBeVisible()
  await expect(seg(page)).toBeVisible()
  const base = { on: await segCount(page, '진행 중'), done: await segCount(page, '완료'), all: await segCount(page, '전체') }
  const out0 = await big(page, 0)
  const k = [await kval(page, 0), await kval(page, 1), await kval(page, 2)]
  const bodies = [
    // A: card, 6 months with a fee: 1,290,000 + 35,000 → 220,830 × 5, last 220,850; the first round is this month
    instBody(nA, { how: 'installment', payBy: 'card', amount: 1_290_000, fee: 35_000, count: 6, rounds: rounds(ym, 28, [220_830, 220_830, 220_830, 220_830, 220_830, 220_850]) }),
    // B: card, 12 months interest free, four rounds paid (the fourth is this month)
    instBody(nB, { how: 'installment', payBy: 'card', amount: 1_899_000, count: 12, rounds: rounds(ymAdd(ym, -3), 16, Array(12).fill(158_250), 4) }),
    // C: split in three, salary account, from next month
    instBody(nC, { how: 'split', payBy: 'salary', amount: 900_000, count: 3, rounds: rounds(ymAdd(ym, 1), 25, [300_000, 300_000, 300_000]) }),
    // D: all paid
    instBody(nD, { how: 'installment', payBy: 'card', amount: 549_000, count: 3, rounds: rounds(ymAdd(ym, -5), 16, [183_000, 183_000, 183_000], 3) }),
  ]
  await withSpendings(request, bodies, async (ids) => {
    await page.reload()
    await expect(seg(page)).toBeVisible()
    // the filter counts: three in progress, one done
    expect(await segCount(page, '진행 중')).toBe(base.on + 3)
    expect(await segCount(page, '완료')).toBe(base.done + 1)
    expect(await segCount(page, '전체')).toBe(base.all + 4)
    // the month card: A round 1 (the 28th) + a round of B — round 5 (next month's 16th, paid with this month's pay; round 4
    // of the 16th is last month's by the same rule, the same amount)
    expect(await big(page, 0), 'the month card: A round 1 + a round of B').toBe(out0 + 220_830 + 158_250)
    // the three cards: left to pay, this month's rounds, fees
    expect(await kval(page, 0)).toBe(k[0]! + 1_325_000 + 1_266_000 + 900_000)
    expect(await kval(page, 1)).toBe(k[1]! + 220_830 + 158_250)
    expect(await kval(page, 2)).toBe(k[2]! + 35_000)
    await expect(kcard(page, 1).locator('.kcol')).toHaveCount(6)
    await expect(listItem(page, nD)).toHaveCount(0) // done is not in 진행 중

    // B: interest free, four paid
    await openInst(page, nB)
    await expect(strip(page, nB)).toHaveAttribute('aria-label', `${nB} 회차, 12회 중 4회 냄`)
    await expect(listItem(page, nB)).toContainText('카드 할부 12개월 · 무이자')
    await expect(listItem(page, nB)).toContainText('매달 청구')
    expect(await kvv(page, '총액')).toBe(1_899_000)
    await expect(kv(page, '총액')).toContainText('무이자')
    expect(await kvv(page, '낸 금액')).toBe(633_000)
    await expect(kv(page, '낸 금액')).toContainText('4회')
    expect(await kvv(page, '남은 금액')).toBe(1_266_000)
    await expect(kv(page, '남은 금액')).toContainText('8회')
    await expect(instRows(page)).toHaveCount(12)
    await expect(roundSt(page, /^냄$/)).toHaveCount(4)
    await expect(roundSt(page, /^다음$/)).toHaveCount(1)
    await expect(roundSt(page, /^남음$/)).toHaveCount(7)

    // C: split (one detail is open at a time)
    await openInst(page, nC)
    await expect(page.locator('.spdet')).toHaveCount(1)
    await expect(listItem(page, nC)).toContainText('나눠 내기 3회')
    await expect(listItem(page, nC)).toContainText('회당')
    await expect(kv(page, '총액')).toContainText('나눠 내기 · 수수료 없음')
    expect(await kvv(page, '회당')).toBe(300_000)
    await expect(instRows(page)).toHaveCount(3)

    // A: the fee and the odd 20 won
    await openInst(page, nA)
    expect(await kvv(page, '총액')).toBe(1_325_000)
    await expect(kv(page, '총액')).toContainText('원금 ₩1,290,000 + 수수료 ₩35,000')
    expect(await kvv(page, '회당')).toBe(220_830)
    await expect(kv(page, '회당')).toContainText('마지막 회차 ₩220,850')
    await expect(instRows(page)).toHaveCount(6)
    expect(digits(await instRows(page).nth(5).locator('td').nth(2).innerText())).toBe(220_850)
    await expect(instRows(page).first().locator('td').nth(4)).toHaveText('다음')
    await expect(page.locator('.spdet').getByText('수수료 ₩35,000을 6회에 나눠 더했어요.')).toBeVisible()
    await expect(page.locator('.spdet').getByText('끝전 ₩20은 마지막 회차가 받아요.')).toBeVisible()
    await expect(page.locator('.spdet').getByRole('status')).toHaveCount(0)
    // 수정 opens the whole-spending editor (W-7): the card's pencil and the detail's 수정
    await expect(listItem(page, nA).getByRole('button', { name: `${nA} 수정` })).toHaveCount(2)
    await expect(listItem(page, nA).getByRole('button', { name: `${nA} 수정` }).first()).toBeEnabled()

    // edit round 1: 220,830 → 200,000 shows 고침 and the difference, and the month card moves
    await page.getByRole('button', { name: '1회차 수정' }).click()
    const e1 = sheet(page, `회차 수정 · ${nA} 1/6회`)
    await expect(e1).toBeVisible()
    await expect(e1.getByText('저장하면 변경 내역에 남아요.')).toBeVisible()
    await e1.getByLabel('금액 (₩)').fill('200000')
    await saveSheet(page, `회차 수정 · ${nA} 1/6회`)
    await expect(instRows(page).first()).toContainText('· 고침')
    await expect(instRows(page).nth(1)).not.toContainText('· 고침')
    await expect(page.locator('.spdet').getByRole('status')).toContainText('총액보다 ₩20,830 적어요')
    expect(await big(page, 0)).toBe(out0 + 200_000 + 158_250)
    const got1 = ((await state(request)).spendings as unknown as Inst[]).find((x) => x.id === ids[0])!
    expect(got1.rounds[0]).toMatchObject({ amount: 200_000, edited: true, state: 'left' })

    // mark round 2 paid: the state alone does not mark it edited
    await page.getByRole('button', { name: '2회차 수정' }).click()
    const e2 = sheet(page, `회차 수정 · ${nA} 2/6회`)
    await e2.getByRole('group', { name: /^상태/ }).getByRole('button', { name: '냄', exact: true }).click()
    await saveSheet(page, `회차 수정 · ${nA} 2/6회`)
    await expect(strip(page, nA)).toHaveAttribute('aria-label', `${nA} 회차, 6회 중 1회 냄`)
    await expect(instRows(page).nth(1).locator('td').nth(4)).toHaveText('냄')
    await expect(instRows(page).nth(1)).not.toContainText('· 고침')
    const got2 = ((await state(request)).spendings as unknown as Inst[]).find((x) => x.id === ids[0])!
    expect(got2.rounds[1]).toMatchObject({ amount: 220_830, edited: false, state: 'paid' })
    expect(await kvv(page, '낸 금액')).toBe(220_830)

    // early payoff: the date is today, the amount the sum left; lower it; five rounds merge and one is added
    await page.getByRole('button', { name: '중도 완납', exact: true }).click()
    const po = sheet(page, `중도 완납 · ${nA}`)
    await expect(po).toBeVisible()
    expect(await readDate(fld(po, '완납일'))).toBe(todayKst())
    await expect(po.getByLabel('완납 금액 (₩)')).toHaveValue('1,083,340')
    await po.getByLabel('완납 금액 (₩)').fill('1000000')
    await saveSheet(page, `중도 완납 · ${nA}`, '완납하기')
    await expect(instRows(page)).toHaveCount(7)
    await expect(roundSt(page, /^중도 완납으로 합침$/)).toHaveCount(5)
    await expect(instRows(page).last()).toContainText('중도 완납')
    expect(digits(await instRows(page).last().locator('td').nth(2).innerText())).toBe(1_000_000)
    await expect(page.locator('.spdet').getByRole('status')).toContainText('총액보다 ₩104,170 적어요')
    const got3 = ((await state(request)).spendings as unknown as Inst[]).find((x) => x.id === ids[0])!
    expect(got3.rounds.map((r) => r.state)).toEqual(['merged', 'paid', 'merged', 'merged', 'merged', 'merged', 'left'])
    expect(got3.rounds[6]).toMatchObject({ no: 7, amount: 1_000_000, date: todayKst(), edited: false })
    // the payoff round is a card bill dated today: it counts in the month of the pay before it (spec 018 S-5, A-14 — the
    // user's rule, a bill on the pay day itself with the pay before), so it is in this month only after this month's pay
    // day (rc2-11 item 4: the test failed on days 1–25 with the seed's pay day 25)
    const s0 = (await state(request)).settings
    expect(plainPay(s0), 'calendar months and no weekend rule on the pay day').toBe(true)
    const payoffIn = cardYm(todayKst(), s0.payDay) === ym ? 1_000_000 : 0
    expect(await big(page, 0), 'the merged rounds left the month, the payoff round (today) is in the month of the pay before it').toBe(out0 + 158_250 + payoffIn)
    await expect(page.getByRole('button', { name: '중도 완납', exact: true })).toBeVisible() // one round is still left

    // cancel: asks first; the left round leaves the month and the 진행 중 count
    const onBefore = await segCount(page, '진행 중')
    await page.locator('.spdet').getByRole('button', { name: '취소', exact: true }).click()
    const ask = page.getByRole('dialog', { name: `${nA}을(를) 취소할까요?` })
    await expect(ask).toBeVisible()
    await ask.getByRole('button', { name: '취소하기' }).click()
    await expect(ask).toBeHidden()
    expect(await segCount(page, '진행 중')).toBe(onBefore - 1)
    await seg(page).getByRole('button', { name: /^전체/ }).click()
    await openInst(page, nA)
    await expect(listItem(page, nA).locator('.spi1 .kpill')).toHaveText('취소')
    expect(await big(page, 0), 'a cancelled spending keeps only what was paid').toBe(out0 + 158_250)
    expect(await kvv(page, '남은 금액')).toBe(0)
    await expect(page.getByRole('button', { name: '중도 완납', exact: true })).toHaveCount(0)
    // turn it back on with the same button
    await page.getByRole('button', { name: '다시 켜기' }).click()
    await expect(listItem(page, nA).locator('.spi1 .kpill', { hasText: '취소' })).toHaveCount(0)
    await expect(page.locator('.spdet').getByRole('button', { name: '취소', exact: true })).toBeVisible()
    expect(await big(page, 0)).toBe(out0 + 158_250 + payoffIn)
    expect(((await state(request)).spendings as unknown as Inst[]).find((x) => x.id === ids[0])!.cancelled).toBe(false)

    // 버퍼 사용 is a filter like the others (spec 013 S-8)
    await dd(page, '내는 방식').click()
    await expect(page.getByRole('option', { name: /^버퍼 사용/ })).not.toHaveAttribute('aria-disabled', 'true')
    await page.keyboard.press('Escape')
    // the 카드 할부 / 나눠 내기 filter
    await choose(dd(page, '내는 방식'), { label: '나눠 내기' })
    await expect(listItem(page, nC)).toBeVisible()
    await expect(listItem(page, nB)).toHaveCount(0)
  })
})

test('(S-4) a round the server refuses keeps its editor open and shows the reason; nothing is saved', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const n = `${MARK}-big`
  await withSpendings(request, [instBody(n, { how: 'split', payBy: 'salary', amount: 600_000, count: 2, rounds: rounds(ymAdd(thisYm(), 1), 25, [300_000, 300_000]) })], async (ids) => {
    await page.goto('/spend/inst')
    await openInst(page, n)
    await page.getByRole('button', { name: '1회차 수정' }).click()
    const s = sheet(page, `회차 수정 · ${n} 1/2회`)
    await s.getByLabel('금액 (₩)').fill('2147483647')
    await s.getByRole('button', { name: '저장', exact: true }).click()
    await expect(s.getByRole('alert')).toBeVisible()
    await expect(s).toBeVisible()
    await s.getByRole('button', { name: '취소', exact: true }).click()
    await expect(s).toBeHidden()
    const got = ((await state(request)).spendings as unknown as Inst[]).find((x) => x.id === ids[0])!
    expect(got.rounds[0]!.amount).toBe(300_000)
  })
})

test('(V-7) the 할부 tab and its round editor at 390px: stacked, no sideways scroll', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const n = `${MARK}-ph-${'가나다라마바사'.repeat(5)}`
  await withSpendings(request, [instBody(n, { how: 'installment', payBy: 'card', amount: 1_290_000, fee: 35_000, count: 6, rounds: rounds(thisYm(), 28, [220_830, 220_830, 220_830, 220_830, 220_830, 220_850]) })], async () => {
    await page.goto('/spend/inst')
    await expect(card(page)).toBeVisible()
    await openInst(page, n)
    const fits = async (what: string) => {
      const w = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, c: document.documentElement.clientWidth }))
      expect(w.s, `${what}: scrollWidth ${w.s} > clientWidth ${w.c}`).toBeLessThanOrEqual(w.c)
    }
    // spec 022: the detail opens inside its card, under the card's own lines (was a pane below the list)
    const cb = await listItem(page, n).locator('.spi1').boundingBox()
    const db = await listItem(page, n).locator('.spdet').boundingBox()
    expect(db!.y, 'the detail is below the card head').toBeGreaterThanOrEqual(cb!.y + cb!.height - 1)
    await fits('detail')
    await page.getByRole('button', { name: '1회차 수정' }).first().click()
    await expect(sheet(page, /^회차 수정/)).toBeVisible()
    await fits('round editor')
    const box = await sheet(page, /^회차 수정/).boundingBox()
    expect(box!.x + box!.width).toBeLessThanOrEqual(390)
    await sheet(page, /^회차 수정/).getByRole('button', { name: '취소', exact: true }).click()
    await page.getByRole('button', { name: '중도 완납', exact: true }).click()
    await expect(sheet(page, /^중도 완납/)).toBeVisible()
    await fits('early payoff')
  })
})

test('(S-10) the 할부 tab in English', async ({ page, request }) => {
  const prefs = (await state(request)).preferences
  expect((await api(request, 'PUT', '/api/preferences', { ...prefs, language: 'en' })).status).toBe(200)
  const n = `${MARK}-en`
  try {
    await withSpendings(request, [instBody(n, { how: 'installment', payBy: 'card', amount: 1_290_000, fee: 35_000, count: 6, rounds: rounds(thisYm(), 28, [220_830, 220_830, 220_830, 220_830, 220_830, 220_850]) })], async () => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/spend/inst')
      await expect(page.getByRole('group', { name: 'Filter by status' }).getByRole('button')).toHaveText([/^In progress\s*\d+$/, /^Done\s*\d+$/, /^All\s*\d+$/])
      await openInst(page, n)
      await expect(page.getByRole('button', { name: 'Pay off early', exact: true })).toBeVisible()
      await expect(page.locator('.spdet .sptbl thead th')).toHaveText(['Round', 'Billing date', 'Amount', 'Counted', 'Status', 'Edit'])
      await expect(instRows(page).first()).toContainText('Next')
      await expect(page.locator('.spdet .kv')).toContainText('Principal ₩1,290,000 + fee ₩35,000')
      await page.getByRole('button', { name: 'Edit Round 1' }).click()
      await expect(sheet(page, `Edit round · ${n} 1/6`)).toBeVisible()
      await sheet(page, `Edit round · ${n} 1/6`).getByRole('button', { name: 'Cancel', exact: true }).click()
    })
  } finally {
    await api(request, 'PUT', '/api/preferences', prefs)
  }
})

// ---------- W-7: the three-step editor (spec 011 S-2, S-3, S-4, S-6, S-8; V-6, V-7) ----------
const EDM = `${RUN}-ed`
type FullSpend = {
  id: string; name: string; note: string; category: string; bought: string; amount: number; currency: string; fxRate: number | null
  how: string; payBy: string; count: number; fee: number; interval: string | null; cancelled: boolean; rounds: R[]
}
type Cfg = { billingDay: number; billingShift: string; fxRate: number; fxBuffer: number; payDay: number; payShift?: string; monthBasis?: string }
const cfg = async (request: APIRequestContext) => ((await state(request)) as unknown as { settings: Cfg }).settings
const mineEd = async (request: APIRequestContext) => ((await state(request)) as unknown as { spendings: FullSpend[] }).spendings.filter((s) => s.name.startsWith(EDM))
const byName = async (request: APIRequestContext, n: string) => (await mineEd(request)).find((s) => s.name === `${EDM}-${n}`)!
/** Remove what the editor tests made, by id, and say it is gone. */
async function cleanEd(request: APIRequestContext) {
  for (const s of await mineEd(request)) await api(request, 'DELETE', `/api/spendings/${s.id}`)
  expect(await mineEd(request), 'the editor tests leave no spending').toHaveLength(0)
}
// spec 022: the editor is a kit Dialog with its step line (ol.steps); a choice is a Seg named by its label (grpOf), a date
// a DateField in its field (fld), the method and the card Dropdowns (#sp-pay, #sp-card), the rounds a table in sp-plan
const grp = (s: ReturnType<typeof sheet>, name: string) => grpOf(s, name)
const next = (s: ReturnType<typeof sheet>) => s.getByRole('button', { name: '다음', exact: true }).click()
const stepsOf = (s: ReturnType<typeof sheet>) => s.locator('ol.steps li').filter({ hasText: /\S/ }) // not the lines between steps
const curStep = (s: ReturnType<typeof sheet>) => s.locator('ol.steps li[aria-current="step"]')
const planRows = (s: ReturnType<typeof sheet>) => s.getByTestId('sp-plan').locator('tbody tr')
/** The question a save or a delete asks (spec 022: one more Dialog, "… 할까요?"; was an alertdialog). */
const ask = (page: Page) => page.getByRole('dialog', { name: /할까요\?$/ })
async function openAdd(page: Page, tab: 'general' | 'inst') {
  await page.goto(`/spend/${tab}`)
  await expect(card(page)).toBeVisible()
  await page.getByRole('button', { name: tab === 'general' ? '지출 추가' : '할부 추가', exact: true }).click()
  const s = sheet(page, tab === 'general' ? '지출 추가' : '할부 추가')
  await expect(s).toBeVisible()
  return s
}
async function fillBought(s: ReturnType<typeof sheet>, name: string, amount: string, date?: string) {
  await s.getByTestId('sp-name').fill(name)
  await s.locator('#sp-amount').fill(amount)
  if (date) await fillDate(fld(s, '결제일'), date)
}
const sepDigits = (t: string) => Number(t.replace(/[^\d]/g, ''))
const ymdAdd = (d: string, n: number) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10) + n)).toISOString().slice(0, 10)

test('(S-2, S-4, W-7) 지출 추가: a card lump sum is billed on the billing day of the next month; the steps, the rounds and the saved values', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const c = await cfg(request)
  const name = `${EDM}-lump`
  try {
    const s = await openAdd(page, 'general')
    await expect(stepsOf(s)).toHaveText([/무엇을 샀나요$/, /내는 방식$/, /회차 확인$/])
    await expect(curStep(s)).toContainText('무엇을 샀나요')
    // a name and an amount are needed to go on, and the editor says which
    await next(s)
    await expect(s.getByRole('alert')).toContainText('내용을 적어 주세요')
    await fillBought(s, name, '159000', '2031-03-10')
    await expect(s.getByRole('radio', { name: '생활' })).toHaveAttribute('aria-checked', 'true')
    await s.getByRole('radio', { name: '가전' }).click()
    await next(s)
    await expect(curStep(s)).toContainText('내는 방식')
    await expect(grp(s, '내는 방식').getByRole('button', { name: '일시불', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(s.locator('#sp-pay')).toContainText(`카드 · 매달 ${c.billingDay}일 청구`)
    const first = await readDate(fld(s, '청구일'))
    expect(first.slice(0, 7), 'the card is billed the month after the purchase').toBe('2031-04')
    if (c.billingShift === 'none') expect(first.slice(8)).toBe(String(c.billingDay).padStart(2, '0'))
    await next(s)
    await expect(s.getByTestId('sp-plan')).toContainText('한 번 · ₩159,000')
    await expect(planRows(s)).toHaveCount(1)
    await expect(planRows(s).first()).toContainText(first)
    // the bill of April is paid with the pay day before it (spec 018 S-5): that month's left over takes it
    expect(plainPay(c), 'calendar months and no weekend rule on the pay day').toBe(true)
    await expect(s.getByText(`${Number(cardYm(first, c.payDay).slice(5, 7))}월 여유에서 빠지고 일반에 들어가요`)).toBeVisible()
    await expect(curStep(s)).toContainText('회차 확인')
    await expect(s.getByText('저장하면 변경 내역에 남아요')).toBeVisible()
    await saveSheet(page, '지출 추가')
    const got = await byName(request, 'lump')
    expect(got).toMatchObject({ name, category: '가전', bought: '2031-03-10', amount: 159_000, currency: 'KRW', fxRate: null, how: 'lump', payBy: 'card', count: 1, fee: 0, interval: null, cancelled: false })
    expect(got.rounds).toEqual([{ no: 1, date: first, amount: 159_000, state: 'left', edited: false }])
    // it is in the list of the 일반 tab (its month, 2031-04, is not this one: the whole list)
    await allMonths(page)
    await expect(page.getByRole('button', { name: `${name} 수정` })).toBeEnabled()
  } finally {
    await cleanEd(request)
  }
})

test('(S-4, W-7) 할부 추가: a card installment with a fee shows 6 rounds with the odd 20 won on the last, and saves them', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const c = await cfg(request)
  try {
    const s = await openAdd(page, 'inst')
    await fillBought(s, `${EDM}-fee`, '1290000', '2031-03-10')
    await next(s)
    await expect(grp(s, '내는 방식').getByRole('button', { name: '카드 할부', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(grp(s, '할부 개월').getByRole('button', { name: '6개월', exact: true })).toHaveAttribute('aria-pressed', 'true')
    // an installment is always on the card: the method offers the card alone (spec 022: was a disabled select)
    expect(await optionTexts(s.locator('#sp-pay'))).toEqual([`카드 · 매달 ${c.billingDay}일 청구`])
    await expect(s.getByLabel('수수료 합계 (₩)')).toHaveCount(0)
    await grp(s, '이자').getByRole('button', { name: '유이자', exact: true }).click()
    await s.getByLabel('수수료 합계 (₩)').fill('35000')
    await next(s)
    await expect(s.getByTestId('sp-plan')).toContainText('6개월')
    await expect(s.getByTestId('sp-plan')).toContainText('수수료 ₩35,000 포함 ₩1,325,000')
    await expect(s.getByTestId('sp-plan')).toContainText('회당 ₩220,830')
    await expect(planRows(s)).toHaveCount(6)
    await expect(planRows(s).last()).toContainText('₩220,850')
    await expect(s.getByText('끝전 ₩20은 마지막 회차가 받아요.').first()).toBeVisible()
    await expect(s.getByText('회차마다 청구일 바로 앞 월급의 달 여유에서 빠지고 할부에 들어가요')).toBeVisible()
    await saveSheet(page, '할부 추가')
    const got = await byName(request, 'fee')
    expect(got).toMatchObject({ how: 'installment', payBy: 'card', count: 6, fee: 35_000, amount: 1_290_000, interval: null, fxRate: null })
    expect(got.rounds.map((r) => r.amount)).toEqual([220_830, 220_830, 220_830, 220_830, 220_830, 220_850])
    expect(got.rounds.every((r) => r.state === 'left' && !r.edited)).toBe(true)
    expect(got.rounds[0]!.date.slice(0, 7)).toBe('2031-04')
    if (c.billingShift === 'none') expect(got.rounds.map((r) => r.date.slice(8))).toEqual(Array(6).fill(String(c.billingDay).padStart(2, '0')))
    await expect(listItem(page, `${EDM}-fee`)).toBeVisible()
  } finally {
    await cleanEd(request)
  }
})

test('(S-4, W-7) 나눠 내기: every 2 weeks from a date, and "날짜 직접 정하기" with one date input per round', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  try {
    // every two weeks, three times, paid from the salary account
    let s = await openAdd(page, 'inst')
    await fillBought(s, `${EDM}-bi`, '900000', '2031-03-10')
    await next(s)
    await grp(s, '내는 방식').getByRole('button', { name: '나눠 내기', exact: true }).click()
    await expect(grp(s, '나눠 낼 횟수').getByRole('button', { name: '3회', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(grp(s, '이자')).toHaveCount(0) // a split payment has no fee
    await choose(s.getByRole('button', { name: /^간격/ }), { label: '2주마다' })
    await choose(s.locator('#sp-pay'), { label: '급여 통장' })
    await expect(fld(s, '1회차 날짜')).toBeVisible()
    await fillDate(fld(s, '1회차 날짜'), '2031-03-10')
    await next(s)
    await expect(s.getByTestId('sp-plan')).toContainText('3회')
    await expect(planRows(s)).toHaveText([/2031-03-10.*₩300,000/, /2031-03-24.*₩300,000/, /2031-04-07.*₩300,000/])
    await expect(s.getByText('회차마다 그 달 여유에서 빠지고 할부에 들어가요')).toBeVisible()
    await saveSheet(page, '할부 추가')
    const bi = await byName(request, 'bi')
    expect(bi).toMatchObject({ how: 'split', payBy: 'salary', count: 3, fee: 0, interval: 'biweekly' })
    expect(bi.rounds.map((r) => [r.date, r.amount])).toEqual([['2031-03-10', 300_000], ['2031-03-24', 300_000], ['2031-04-07', 300_000]])

    // the user picks the date of each of four rounds; a fee is not asked
    s = await openAdd(page, 'inst')
    await fillBought(s, `${EDM}-cu`, '100000', '2031-03-10')
    await next(s)
    await grp(s, '내는 방식').getByRole('button', { name: '나눠 내기', exact: true }).click()
    await grp(s, '나눠 낼 횟수').getByRole('button', { name: '4회', exact: true }).click()
    await choose(s.getByRole('button', { name: /^간격/ }), { label: '날짜 직접 정하기' })
    await expect(s.locator('.fld .lbl', { hasText: /^\d회차 날짜$/ })).toHaveCount(4)
    const picks = ['2031-05-02', '2031-05-20', '2031-07-01', '2031-12-24']
    for (const [i, d] of picks.entries()) await fillDate(fld(s, `${i + 1}회차 날짜`), d)
    await next(s)
    await expect(planRows(s)).toHaveText(picks.map((d) => new RegExp(`${d}.*₩25,000`)))
    await saveSheet(page, '할부 추가')
    const cu = await byName(request, 'cu')
    expect(cu).toMatchObject({ how: 'split', count: 4, interval: 'custom' })
    expect(cu.rounds.map((r) => r.date)).toEqual(picks)
  } finally {
    await cleanEd(request)
  }
})

test('(S-3, V-6, W-7) USD from the subscription account: KRW at the rate with the buffer, kept with its rate; the month card and the transfer move', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const c = await cfg(request)
  const krw = Math.round(49 * c.fxRate * (1 + c.fxBuffer / 100))
  await page.goto('/spend/general')
  await expect(card(page)).toBeVisible()
  const before = await big(page, 1)
  try {
    const s = await openAdd(page, 'general')
    await s.getByTestId('sp-name').fill(`${EDM}-usd`)
    await s.getByRole('button', { name: 'USD', exact: true }).click()
    await s.locator('#sp-amount').fill('49')
    await expect(s.getByTestId('sp-fx')).toContainText(`₩${c.fxRate.toLocaleString('en-US')}`)
    await expect(s.getByTestId('sp-fx')).toContainText(`버퍼 ${c.fxBuffer}%`)
    expect(sepDigits(await s.getByTestId('sp-krw').innerText())).toBe(krw)
    await s.getByRole('radio', { name: '기타 · 직접 입력' }).click()
    await s.getByLabel('분류 직접 입력').fill('교육')
    await next(s)
    await choose(s.locator('#sp-pay'), { label: '구독 통장' })
    await next(s)
    await expect(s.getByTestId('sp-plan')).toContainText(`₩${krw.toLocaleString('en-US')}`)
    await expect(s.getByText(/월 구독 이체에 더해지고 일반에 들어가요/)).toBeVisible()
    await saveSheet(page, '지출 추가')
    const got = await byName(request, 'usd')
    expect(got).toMatchObject({ currency: 'USD', amount: 49, fxRate: c.fxRate, fxBuffer: c.fxBuffer, how: 'lump', payBy: 'subs', category: '교육' })
    expect(got.rounds).toHaveLength(1)
    expect(got.rounds[0]!.amount).toBe(krw)
    // the round is on the day of the purchase (today): this month's card adds it to the subscription transfer
    expect(got.rounds[0]!.date).toBe(todayKst())
    await page.reload()
    await expect(card(page)).toBeVisible()
    expect(await big(page, 1) - before, 'the subscription transfer gets the KRW amount').toBe(krw)
  } finally {
    await cleanEd(request)
  }
})

test('(spec 013 S-8) 버퍼 사용 can be chosen; it asks for a card with a paying account', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const s = await openAdd(page, 'general')
  await s.getByTestId('sp-name').fill(`${EDM}-buf`)
  await s.locator('#sp-amount').fill('1000')
  await next(s)
  const how = grp(s, '내는 방식')
  const buf = how.getByRole('button', { name: '버퍼 사용', exact: true })
  await expect(buf).toBeEnabled()
  await buf.click()
  await expect(buf).toHaveAttribute('aria-pressed', 'true')
  await expect(s.getByText('채울 개월').first()).toBeVisible()
  await expect(s.getByText('버퍼 사용은 준비 중이에요.')).toHaveCount(0)
  await s.getByRole('button', { name: '취소', exact: true }).click()
  await expect(s).toBeHidden()
})

test('(S-4, S-6, W-7) 수정: no change keeps the rounds as they were, edited flags and paid marks included; a change asks before the rounds are worked out again', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const name = `${EDM}-re`
  const ym = ymAdd(thisYm(), 1)
  const original: R[] = [
    { no: 1, date: `${ym}-16`, amount: 100_000, state: 'paid', edited: false },
    { no: 2, date: `${ymAdd(ym, 1)}-20`, amount: 110_000, state: 'left', edited: true },
    { no: 3, date: `${ymAdd(ym, 2)}-16`, amount: 90_000, state: 'left', edited: false },
  ]
  try {
    const made = await api(request, 'POST', '/api/spendings', instBody(name, { how: 'installment', payBy: 'card', amount: 300_000, count: 3, rounds: original }))
    expect(made.status).toBe(201)
    await page.goto('/spend/inst')
    await listItem(page, name).getByRole('button', { name: `${name} 수정` }).first().click()
    const s = sheet(page, `할부 수정 · ${name}`)
    await expect(s).toBeVisible()
    await expect(s.getByTestId('sp-name')).toHaveValue(name)
    await expect(s.locator('#sp-amount')).toHaveValue('300,000')
    await next(s)
    await expect(grp(s, '할부 개월').getByRole('button', { name: '3개월', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(grp(s, '이자').getByRole('button', { name: '무이자', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(readDate(fld(s, '첫 청구일'))).resolves.toBe(original[0]!.date)
    await next(s)
    // the stored rounds are shown as they are, without a warning
    await expect(planRows(s)).toHaveCount(3)
    await expect(planRows(s).nth(1)).toContainText('고침')
    await expect(planRows(s).nth(0)).toContainText('냄')
    await expect(planRows(s).nth(1)).toContainText('₩110,000')
    await expect(s.getByTestId('sp-replan')).toHaveCount(0)
    await s.getByTestId('sp-note').fill('고친 메모') // spec 022: the memo field is always shown
    await saveSheet(page, `할부 수정 · ${name}`)
    let got = await byName(request, 're')
    expect(got.note).toBe('고친 메모')
    expect(got.rounds, 'the rounds are exactly as they were').toEqual(original)

    // 6 months instead of 3: the editor warns, and asks again on save; "취소" there saves nothing
    await page.getByRole('button', { name: `${name} 수정` }).click()
    const e = sheet(page, `할부 수정 · ${name}`)
    await expect(e).toBeVisible()
    await next(e)
    await grp(e, '할부 개월').getByRole('button', { name: '6개월', exact: true }).click()
    await next(e)
    await expect(planRows(e)).toHaveCount(6)
    await expect(e.getByTestId('sp-replan')).toContainText('냄 1개 · 고친 회차 1개')
    await expect(planRows(e).first()).toContainText('냄') // the new rounds show their states
    await expect(planRows(e).nth(1)).toContainText('남음')
    await e.getByRole('button', { name: '저장', exact: true }).click()
    const q = ask(page)
    await expect(q).toHaveAccessibleName('회차를 다시 계산할까요?')
    await q.getByRole('button', { name: '취소', exact: true }).click()
    await expect(q).toBeHidden()
    await expect(e).toBeVisible()
    expect((await byName(request, 're')).rounds, 'nothing was saved').toEqual(original)
    await e.getByRole('button', { name: '저장', exact: true }).click()
    await ask(page).getByRole('button', { name: '다시 계산하고 저장', exact: true }).click()
    await expect(e).toBeHidden()
    got = await byName(request, 're')
    expect(got.count).toBe(6)
    expect(got.rounds.map((r) => r.amount)).toEqual(Array(6).fill(50_000))
    expect(got.rounds.map((r) => r.state)).toEqual(['paid', 'left', 'left', 'left', 'left', 'left'])
    expect(got.rounds.every((r) => !r.edited)).toBe(true)
    expect(got.rounds[0]!.date).toBe(original[0]!.date) // the first date is kept
    expect(got.rounds.map((r) => r.date.slice(0, 7))).toEqual([0, 1, 2, 3, 4, 5].map((k) => ymAdd(ym, k)))
  } finally {
    await cleanEd(request)
  }
})

test('(S-6, W-7) 일반 수정: mark the single round 냄, then delete inside the editor after a confirmation', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const name = `${EDM}-gen`
  try {
    expect((await api(request, 'POST', '/api/spendings', { ...lump(name, 55_000, 'salary') })).status).toBe(201)
    await page.goto('/spend/general')
    await page.getByRole('button', { name: `${name} 수정` }).click()
    const s = sheet(page, `지출 수정 · ${name}`)
    await expect(s).toBeVisible()
    await next(s); await next(s)
    await expect(grp(s, '상태').getByRole('button', { name: '남음', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await grp(s, '상태').getByRole('button', { name: '냄', exact: true }).click()
    await saveSheet(page, `지출 수정 · ${name}`)
    const got = await byName(request, 'gen')
    expect(got.rounds).toHaveLength(1)
    expect(got.rounds[0]).toMatchObject({ state: 'paid', amount: 55_000, edited: false })
    await expect(page.locator('table.sptbl tbody tr').filter({ hasText: name })).toContainText('확인됨') // 냄: confirmed at its amount (spec 022's mark)

    // cancel the confirmation: still there; confirm: gone
    await page.getByRole('button', { name: `${name} 수정` }).click()
    const e = sheet(page, `지출 수정 · ${name}`)
    await next(e); await next(e)
    await e.getByRole('button', { name: '삭제', exact: true }).click()
    const q = ask(page)
    await expect(q).toHaveAccessibleName(`${name}을(를) 삭제할까요?`)
    await q.getByRole('button', { name: '취소', exact: true }).click()
    await expect(q).toBeHidden()
    expect(await mineEd(request)).toHaveLength(1)
    await deleteInSheet(page, `지출 수정 · ${name}`)
    expect(await mineEd(request), 'the spending and its rounds are gone').toHaveLength(0)
    await expect(page.getByRole('button', { name: `${name} 수정` })).toHaveCount(0)
  } finally {
    await cleanEd(request)
  }
})

test('(S-4, W-7) the server says no: the editor stays open with the reason and nothing is saved', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  try {
    const s = await openAdd(page, 'general')
    await fillBought(s, `${EDM}-big`, '2147483648') // KRW 2,147,483,648 does not fit a round
    await next(s); await next(s)
    await s.getByRole('button', { name: '저장', exact: true }).click()
    await expect(s.getByRole('alert')).toBeVisible()
    await expect(s).toBeVisible()
    expect(await mineEd(request)).toHaveLength(0)
    await s.getByRole('button', { name: '취소', exact: true }).last().click() // the foot's, not the 취소 of the 상태 control
  } finally {
    await cleanEd(request)
  }
})

test('(S-8, W-7) 기록 추가 › 일회성 지출 › 다음 opens the three-step editor on the 일반 tab; the round is in the upcoming payments and on the calendar', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const today = todayKst()
  const name = `${EDM}-home`
  const nameS = `${EDM}-hs`
  try {
    // a split with its first round today, 3 payments: "1/3회". The later rounds are 40 and 80 days ahead: on any day
    // of the year that is outside the 31 days the home lists and in a later calendar month than today's. (Next
    // month's 28th, as this test had it, is inside the 31 days from the 27th or 28th of a month on: two rows then.)
    const rs: R[] = [0, 1, 2].map((k) => ({ no: k + 1, date: k === 0 ? today : kstDay(40 * k), amount: 40_000, state: 'left', edited: false }))
    expect((await api(request, 'POST', '/api/spendings', instBody(nameS, { how: 'split', payBy: 'salary', amount: 120_000, count: 3, rounds: rs }))).status).toBe(201)
    await go(page, 'home')
    await page.getByRole('button', { name: '기록 추가', exact: true }).click()
    const m = sheet(page, '기록 추가')
    await expect(m.getByRole('radio')).toHaveText([/^확인할 것/, /^일정/, /^구독/, /^일회성 지출/])
    await m.getByRole('radio', { name: /^일회성 지출/ }).click()
    await expect(m.getByRole('button', { name: '다음', exact: true })).toBeEnabled()
    await m.getByRole('button', { name: '다음', exact: true }).click()
    await expect(page).toHaveURL(/\/spend\/general$/)
    const s = sheet(page, '지출 추가')
    await expect(s).toBeVisible()
    await expect(stepsOf(s)).toHaveCount(3)
    await fillBought(s, name, '77000') // bought today, paid from the salary account below
    await next(s)
    await choose(s.locator('#sp-pay'), { label: '급여 통장' })
    await next(s)
    await saveSheet(page, '지출 추가')
    const got = await byName(request, 'home')
    expect(got.rounds[0]).toMatchObject({ date: today, amount: 77_000, state: 'left' })

    // the home's upcoming payments (spec 019 S-13: on the 예정 tab): the name, "n/N회" for a split and nothing for a lump sum
    await go(page, 'home', '예정')
    const pays = page.getByRole('list', { name: '결제 예정' })
    await expect(pays.getByRole('listitem').filter({ hasText: name })).toContainText('₩77,000')
    await expect(pays.getByRole('listitem').filter({ hasText: name })).toContainText('일회성 지출')
    await expect(pays.getByRole('listitem').filter({ hasText: nameS })).toContainText('1/3회')
    await expect(pays.getByRole('listitem').filter({ hasText: nameS })).toContainText('₩40,000')
    await expect(pays.getByRole('listitem').filter({ hasText: nameS })).not.toContainText('2/3회')
    // the calendar tab: the same label on the day
    await page.goto('/events')
    const day = page.getByTestId('events-agenda').locator('.evrow[data-kind="spend"]')
    await expect(day.filter({ hasText: name })).toContainText('₩77,000')
    await expect(day.filter({ hasText: `${nameS} 1/3회` })).toContainText('₩40,000')
    await expect(day.filter({ hasText: `${nameS} 2/3회` })).toHaveCount(0) // a later month's round is on that month's page
    // a round marked paid and a cancelled spending leave both places
    await api(request, 'PUT', `/api/spendings/${got.id}`, { ...got, id: undefined, cancelled: true })
    await page.goto('/')
    await page.reload()
    await page.getByRole('tablist').first().waitFor()
    await page.getByRole('tab', { name: /예정/ }).click() // spec 019 S-13: the payments are on 예정
    await expect(pays.getByRole('listitem').filter({ hasText: name })).toHaveCount(0)
    await expect(pays.getByRole('listitem').filter({ hasText: nameS })).toHaveCount(1)
  } finally {
    await cleanEd(request)
  }
})

test('(V-6 preservation) 기록 추가 still saves 확인할 것 and 일정 (with a month range) and still goes on to the subscription editor', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const text = `${EDM}-todo`
  const title = `${EDM}-ev`
  type Mini = { checks: { id: string; text: string; done: boolean }[]; events: { id: string; when: string; kind: string; title: string; state: string }[] }
  const st = async () => (await state(request)) as unknown as Mini
  try {
    await go(page, 'home')
    await page.getByRole('button', { name: '기록 추가', exact: true }).click()
    const m = sheet(page, '기록 추가')
    // 확인할 것 is the first kind and saves its text with done = false
    await m.getByRole('textbox', { name: /^내용/ }).fill(text)
    await saveSheet(page, '기록 추가')
    const todo = (await st()).checks.find((c) => c.text === text)
    expect(todo, '확인할 것 saved').toMatchObject({ text, done: false })
    // 일정: the 시기 is text, a month range stays a month range, the 종류 defaults to what it was
    await page.getByRole('button', { name: '기록 추가', exact: true }).click()
    await m.getByRole('radio', { name: /^일정/ }).click()
    await m.getByLabel('제목').fill(title)
    await m.getByLabel('날짜 또는 월').fill('2027-01~02')
    await saveSheet(page, '기록 추가')
    const ev = (await st()).events.find((e) => e.title === title)
    expect(ev, '일정 saved').toMatchObject({ when: '2027-01~02', kind: '저축', state: 'todo' })
    // 구독 goes on to the subscription editor, as before
    await page.getByRole('button', { name: '기록 추가', exact: true }).click()
    await m.getByRole('radio', { name: /^구독/ }).click()
    await expect(m.getByRole('button', { name: '다음', exact: true })).toBeVisible()
    await m.getByRole('button', { name: '다음', exact: true }).click()
    await expect(page).toHaveURL(/\/spend\/subs$/)
    await expect(sheet(page, '구독 추가')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(sheet(page, '구독 추가')).toBeHidden()
  } finally {
    const now = await st()
    for (const c of now.checks.filter((x) => x.text === text)) await api(request, 'DELETE', `/api/checks/${c.id}`)
    for (const e of now.events.filter((x) => x.title === title)) await api(request, 'DELETE', `/api/events/${e.id}`)
    const after = await st()
    expect(after.checks.filter((x) => x.text === text)).toHaveLength(0)
    expect(after.events.filter((x) => x.title === title)).toHaveLength(0)
  }
})

test('(V-7, W-7) the editor at 390px: every step fits, no sideways scroll', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const fits = async (label: string) => {
    const w = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth <= document.documentElement.clientWidth, body: [...document.querySelectorAll<HTMLElement>('.modal .body, .modal')].every((e) => e.scrollWidth <= e.clientWidth + 1) }))
    expect(w, `${label}: no sideways scroll`).toEqual({ doc: true, body: true })
  }
  try {
    const s = await openAdd(page, 'inst')
    await expect(s).toBeVisible()
    await s.getByTestId('sp-name').fill(`${EDM}-a-very-long-name-that-has-to-wrap-onto-more-than-one-line-on-a-phone`)
    await s.getByRole('button', { name: 'USD', exact: true }).click()
    await s.locator('#sp-amount').fill('1234.5')
    await s.getByRole('radio', { name: '기타 · 직접 입력' }).click()
    await fits('step 1 (USD, other category)')
    await next(s)
    await grp(s, '이자').getByRole('button', { name: '유이자', exact: true }).click()
    await grp(s, '할부 개월').getByRole('button', { name: '직접', exact: true }).click()
    await fits('step 2 (installment, fee, custom count)')
    await grp(s, '내는 방식').getByRole('button', { name: '나눠 내기', exact: true }).click()
    await grp(s, '나눠 낼 횟수').getByRole('button', { name: '4회', exact: true }).click()
    await choose(s.getByRole('button', { name: /^간격/ }), { label: '날짜 직접 정하기' })
    await fits('step 2 (split, a date for each round)')
    await next(s)
    await expect(planRows(s)).toHaveCount(4)
    await fits('step 3')
    await s.getByRole('button', { name: '취소', exact: true }).click()
  } finally {
    await cleanEd(request)
  }
})

test('(S-10, W-7) the editor in English', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const prefs = (await state(request)).preferences
  expect((await api(request, 'PUT', '/api/preferences', { ...prefs, language: 'en' })).status).toBe(200)
  try {
    await page.goto('/spend/general')
    await page.getByRole('button', { name: 'Add spending', exact: true }).click()
    const s = sheet(page, 'Add spending')
    await expect(s).toBeVisible()
    await expect(stepsOf(s)).toHaveText([/What you bought$/, /How you pay$/, /Check the rounds$/])
    await expect(s.getByTestId('sp-name')).toBeVisible()
    await expect(s.getByRole('radio', { name: 'Appliance' })).toBeVisible()
    await s.getByTestId('sp-name').fill(`${EDM}-en`)
    await s.locator('#sp-amount').fill('12000')
    await s.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(grp(s, 'How you pay').getByRole('button')).toHaveText(['Lump sum', 'Card installment', 'Split payment', 'Use buffer'])
    await s.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(curStep(s)).toContainText('Check the rounds') // spec 022: the step line says the step; the foot says the save
    await expect(s.getByText('Saved to the change history')).toBeVisible()
    await expect(s.getByText(/Comes off the left over of month \d+ and goes to One-off/)).toBeVisible()
    await s.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(s).toBeHidden()
    expect((await byName(request, 'en')).category).toBe('Living') // a category is saved in the words shown
    await page.getByRole('button', { name: `Edit ${EDM}-en` }).click()
    await expect(sheet(page, `Edit spending · ${EDM}-en`)).toBeVisible()
    await sheet(page, `Edit spending · ${EDM}-en`).getByRole('button', { name: 'Cancel', exact: true }).click()
  } finally {
    await api(request, 'PUT', '/api/preferences', prefs)
    await cleanEd(request)
  }
})

test('(review 7, S-3) a USD installment keeps the rate and the buffer it was saved with: a changed buffer moves no total, KPI or difference', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const before = (await state(request)) as unknown as { settings: Record<string, unknown> }
  const settings = before.settings
  const n = `${MARK}-usdi`
  // USD 100 at 1,000 with a 3% buffer is 103,000 over 2 rounds; the fee on a card installment adds 4,000
  const body = { ...instBody(n, { how: 'installment', payBy: 'card', amount: 100, fee: 4_000, count: 2, rounds: rounds(thisYm(), 28, [53_500, 53_500]) }), currency: 'USD', fxRate: 1000, fxBuffer: 3 }
  const feeKpi = async () => kval(page, 2)
  try {
    await withSpendings(request, [body], async () => {
      await page.goto('/spend/inst')
      await openInst(page, n)
      const totals = async () => ({ total: await kv(page, '총액').innerText(), fee: await feeKpi(), left: await kval(page, 0), sub: await kcard(page, 2).innerText() })
      expect(digits(await kv(page, '총액').locator('.v').innerText())).toBe(107_000)
      await expect(kv(page, '총액')).toContainText('원금 ₩103,000 + 수수료 ₩4,000')
      await expect(page.locator('.spdet').getByRole('status')).toHaveCount(0)
      const t0 = await totals()
      expect((await api(request, 'PUT', '/api/settings', { ...settings, fxBuffer: 9 })).status).toBe(200)
      await page.reload()
      await openInst(page, n)
      expect(await totals(), 'the total, the fee card and the left card did not move with the buffer').toEqual(t0)
      await expect(page.locator('.spdet').getByRole('status')).toHaveCount(0)
      // a round marked paid or paid off at the same amount creates no difference either
      await page.getByRole('button', { name: '1회차 수정' }).click()
      const e = sheet(page, `회차 수정 · ${n} 1/2회`)
      await e.getByRole('group', { name: /^상태/ }).getByRole('button', { name: '냄', exact: true }).click()
      await saveSheet(page, `회차 수정 · ${n} 1/2회`)
      await expect(page.locator('.spdet').getByRole('status')).toHaveCount(0)
      expect(digits(await kv(page, '총액').locator('.v').innerText())).toBe(107_000)
    })
  } finally {
    await api(request, 'PUT', '/api/settings', settings)
  }
})

test('(review 7, S-4) the per-round amount is not the odd last round: 1,001 won in 2 rounds is 500 + 501; with the first rounds edited the next plain one is used', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const two = `${MARK}-two`, four = `${MARK}-four`
  const mk = (name: string, amounts: number[], edited: number[]) => instBody(name, { how: 'split', payBy: 'salary', amount: amounts.reduce((a, b) => a + b, 0), count: amounts.length, rounds: rounds(ymAdd(thisYm(), 1), 25, amounts).map((r, i) => ({ ...r, edited: edited.includes(i) })) })
  await withSpendings(request, [mk(two, [500, 501], []), mk(four, [900, 900, 500, 501], [0, 1])], async () => {
    await page.goto('/spend/inst')
    await openInst(page, two)
    expect(digits(await kv(page, '회당').locator('.v').innerText())).toBe(500)
    await expect(kv(page, '회당')).toContainText('마지막 회차 ₩501')
    // two plain rounds are left (the 3rd and the 4th): the 3rd is the per-round amount, the 4th is the last
    await openInst(page, four)
    expect(digits(await kv(page, '회당').locator('.v').innerText())).toBe(500)
    await expect(kv(page, '회당')).toContainText('마지막 회차 ₩501')
    await expect(kv(page, '회당')).toContainText('고친 회차 2개')
  })
})

test('(S-4, A-25, review 8, W-7) a first date set a year on: the later billing dates still move off a holiday of that year', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const before = (await state(request)).settings as unknown as Record<string, unknown>
  let setId = ''
  try {
    // billing day 16, a billing date on a closed day moves to the next business day, and 2027-12-16 (a Thursday) is a holiday
    expect((await api(request, 'PUT', '/api/settings', { ...before, billingDay: 16, billingShift: 'after' })).status).toBe(200)
    const made = await api(request, 'POST', '/api/holiday-sets', { name: `${EDM}-hol`, enabled: true, builtin: null, rules: [{ name: `${EDM}-day`, rdate: ['2027-12-16'] }] })
    expect(made.status).toBe(201)
    setId = (made.json as { id: string }).id
    await page.goto('/spend/inst')
    await page.reload()
    await page.getByRole('button', { name: '할부 추가', exact: true }).click()
    const s = sheet(page, '할부 추가')
    await fillBought(s, `${EDM}-hol`, '300000', '2026-11-10')
    await next(s)
    await expect(grp(s, '할부 개월').getByRole('button', { name: '3개월', exact: true })).toBeVisible()
    await grp(s, '할부 개월').getByRole('button', { name: '3개월', exact: true }).click()
    await fillDate(fld(s, '첫 청구일'), '2027-11-16')
    await next(s)
    await expect(planRows(s)).toHaveCount(3)
    await expect(planRows(s).nth(0)).toContainText('2027-11-16')
    await expect(planRows(s).nth(1)).toContainText('2027-12-17') // not the 16th, a holiday
    await saveSheet(page, '할부 추가')
    const got = await byName(request, 'hol')
    expect(got.rounds.map((r) => r.date).slice(0, 2)).toEqual(['2027-11-16', '2027-12-17'])
  } finally {
    if (setId) await api(request, 'DELETE', `/api/holiday-sets/${setId}`)
    await api(request, 'PUT', '/api/settings', before)
    await cleanEd(request)
    expect(((await api(request, 'GET', '/api/state')).json as { holidaySets: { id: string }[] }).holidaySets.some((h) => h.id === setId), 'the test holiday set is removed').toBe(false)
  }
})

test('(S-5, S-6, review 13, W-7) a lump sum is cancelled and resumed from its editor: 취소 on the tab, out of the month card and the method card', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const name = `${EDM}-cx`
  const row = () => page.locator('table.sptbl tbody tr').filter({ hasText: name })
  const edit = async (pick: '취소' | '남음') => {
    await page.getByRole('button', { name: `${name} 수정` }).click()
    const s = sheet(page, `지출 수정 · ${name}`)
    await next(s); await next(s)
    await grp(s, '상태').getByRole('button', { name: pick, exact: true }).click()
    if (pick === '취소') await expect(s.getByText('반영 안 함')).toBeVisible()
    await saveSheet(page, `지출 수정 · ${name}`)
  }
  try {
    await page.goto('/spend/general')
    await expect(card(page)).toBeVisible()
    const out0 = await big(page, 0)
    const k0 = firstWon(await gCards(page).nth(2).locator('.spkv').innerText())
    expect((await api(request, 'POST', '/api/spendings', lump(name, 55_000, 'salary'))).status).toBe(201)
    await page.reload()
    await expect(card(page)).toBeVisible()
    expect(await big(page, 0)).toBe(out0 + 55_000)
    expect(firstWon(await gCards(page).nth(2).locator('.spkv').innerText())).toBe(k0 + 55_000)

    await edit('취소')
    const got = await byName(request, 'cx')
    expect(got.cancelled).toBe(true)
    expect(got.rounds).toHaveLength(1)
    expect(got.rounds[0]).toMatchObject({ amount: 55_000, state: 'left', edited: false })
    await expect(row()).toContainText('취소')
    await expect(row()).toContainText('반영 안 함')
    expect(await big(page, 0), 'the month card drops it').toBe(out0)
    expect(firstWon(await gCards(page).nth(2).locator('.spkv').innerText()), 'the method card leaves it out').toBe(k0)

    await edit('남음')
    expect((await byName(request, 'cx')).cancelled).toBe(false)
    await expect(row()).not.toContainText('취소')
    expect(await big(page, 0)).toBe(out0 + 55_000)
  } finally {
    await cleanEd(request)
  }
})

test('(S-5, S-6, A-38, review 14, W-7) cancelling a paid lump means refunded: the round is left, it stays so when the amount changes, 냄 counts it again', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const name = `${EDM}-rf`
  const row = () => page.locator('table.sptbl tbody tr').filter({ hasText: name })
  const open = async () => {
    await page.getByRole('button', { name: `${name} 수정` }).click()
    return sheet(page, `지출 수정 · ${name}`)
  }
  try {
    await page.goto('/spend/general')
    await expect(card(page)).toBeVisible()
    const out0 = await big(page, 0)
    const body = lump(name, 40_000, 'salary')
    expect((await api(request, 'POST', '/api/spendings', { ...body, rounds: [{ ...body.rounds[0]!, state: 'paid' }] })).status).toBe(201)
    await page.reload()
    await expect(card(page)).toBeVisible()
    expect(await big(page, 0), 'a paid round counts').toBe(out0 + 40_000)

    // 취소: refunded or not paid → cancelled and left, "반영 안 함", out of the month card
    let s = await open()
    await next(s); await next(s)
    await expect(grp(s, '상태').getByRole('button', { name: '냄', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await grp(s, '상태').getByRole('button', { name: '취소', exact: true }).click()
    await expect(s.getByText('반영 안 함')).toBeVisible()
    await saveSheet(page, `지출 수정 · ${name}`)
    let got = await byName(request, 'rf')
    expect(got.cancelled).toBe(true)
    expect(got.rounds[0]).toMatchObject({ state: 'left', amount: 40_000 })
    await expect(row()).toContainText('반영 안 함')
    expect(await big(page, 0), 'the month card drops it').toBe(out0)

    // a new amount works the rounds out again; no warning about paid rounds; still cancelled and left
    s = await open()
    await s.locator('#sp-amount').fill('45000')
    await next(s); await next(s)
    await expect(grp(s, '상태').getByRole('button', { name: '취소', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(s.getByTestId('sp-replan')).toHaveCount(0)
    await saveSheet(page, `지출 수정 · ${name}`)
    got = await byName(request, 'rf')
    expect(got.cancelled).toBe(true)
    expect(got.rounds).toHaveLength(1)
    expect(got.rounds[0]).toMatchObject({ state: 'left', amount: 45_000 })
    expect(await big(page, 0)).toBe(out0)

    // 냄: counted again
    s = await open()
    await next(s); await next(s)
    await grp(s, '상태').getByRole('button', { name: '냄', exact: true }).click()
    await saveSheet(page, `지출 수정 · ${name}`)
    got = await byName(request, 'rf')
    expect(got.cancelled).toBe(false)
    expect(got.rounds[0]).toMatchObject({ state: 'paid', amount: 45_000 })
    expect(await big(page, 0)).toBe(out0 + 45_000)
  } finally {
    await cleanEd(request)
  }
})

test('(S-4, A-39, review 15, W-7) an installment with a paid round made a lump sum asks first; cancelling the question saves nothing; confirming follows the rule', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const name = `${EDM}-tl`
  const ym = ymAdd(thisYm(), 1)
  const orig: R[] = [
    { no: 1, date: `${ym}-16`, amount: 100_000, state: 'paid', edited: false },
    { no: 2, date: `${ymAdd(ym, 1)}-16`, amount: 100_000, state: 'left', edited: false },
    { no: 3, date: `${ymAdd(ym, 2)}-16`, amount: 100_000, state: 'left', edited: false },
  ]
  try {
    expect((await api(request, 'POST', '/api/spendings', instBody(name, { how: 'installment', payBy: 'card', amount: 300_000, count: 3, rounds: orig }))).status).toBe(201)
    await page.goto('/spend/inst')
    await listItem(page, name).getByRole('button', { name: `${name} 수정` }).first().click()
    const s = sheet(page, `할부 수정 · ${name}`)
    await next(s)
    await grp(s, '내는 방식').getByRole('button', { name: '일시불', exact: true }).click()
    await next(s)
    await expect(s.getByTestId('sp-replan')).toContainText('냄 1개')
    await expect(planRows(s)).toHaveCount(1)
    await expect(planRows(s).first()).toContainText('남음')
    await expect(grp(s, '상태').getByRole('button', { name: '남음', exact: true })).toHaveAttribute('aria-pressed', 'true') // not every round was paid
    await s.getByRole('button', { name: '저장', exact: true }).click()
    const q = ask(page)
    await expect(q).toHaveAccessibleName('회차를 다시 계산할까요?')
    await q.getByRole('button', { name: '취소', exact: true }).click()
    await expect(s).toBeVisible()
    const kept = await byName(request, 'tl')
    expect(kept.how).toBe('installment')
    expect(kept.rounds).toEqual(orig)
    await s.getByRole('button', { name: '저장', exact: true }).click()
    await ask(page).getByRole('button', { name: '다시 계산하고 저장', exact: true }).click()
    await expect(s).toBeHidden()
    const lumped = await byName(request, 'tl')
    expect(lumped).toMatchObject({ how: 'lump', count: 1, cancelled: false })
    expect(lumped.rounds).toHaveLength(1)
    expect(lumped.rounds[0]).toMatchObject({ amount: 300_000, state: 'left', edited: false })

    // every round paid → the lump sum is paid
    const all = orig.map((r) => ({ ...r, state: 'paid' as const }))
    expect((await api(request, 'PUT', `/api/spendings/${lumped.id}`, { ...instBody(name, { how: 'installment', payBy: 'card', amount: 300_000, count: 3, rounds: all }) })).status).toBe(200)
    await page.reload()
    await seg(page).getByRole('button', { name: /^전체/ }).click() // all paid is 완료, not 진행 중
    await listItem(page, name).getByRole('button', { name: `${name} 수정` }).first().click()
    const e = sheet(page, `할부 수정 · ${name}`)
    await next(e)
    await grp(e, '내는 방식').getByRole('button', { name: '일시불', exact: true }).click()
    await next(e)
    await expect(grp(e, '상태').getByRole('button', { name: '냄', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(planRows(e)).toHaveCount(1)
    await expect(planRows(e).first()).toContainText('냄')
    await expect(e.getByTestId('sp-replan')).toContainText('냄 3개')
    await e.getByRole('button', { name: '저장', exact: true }).click()
    await ask(page).getByRole('button', { name: '다시 계산하고 저장', exact: true }).click()
    await expect(e).toBeHidden()
    expect((await byName(request, 'tl')).rounds[0]).toMatchObject({ state: 'paid', amount: 300_000 })

    // the other way: a paid lump sum made a 6-month installment keeps its round 1 paid, after asking
    await page.goto('/spend/general')
    await page.getByRole('button', { name: `${name} 수정` }).click()
    const g = sheet(page, `지출 수정 · ${name}`)
    await next(g)
    await grp(g, '내는 방식').getByRole('button', { name: '카드 할부', exact: true }).click()
    await next(g)
    await expect(g.getByTestId('sp-replan')).toContainText('냄 1개')
    await expect(planRows(g).first()).toContainText('냄')
    await expect(planRows(g).nth(1)).toContainText('남음')
    await g.getByRole('button', { name: '저장', exact: true }).click()
    await ask(page).getByRole('button', { name: '다시 계산하고 저장', exact: true }).click()
    await expect(g).toBeHidden()
    const back = await byName(request, 'tl')
    expect(back).toMatchObject({ how: 'installment', count: 6 })
    expect(back.rounds.map((r) => r.state)).toEqual(['paid', 'left', 'left', 'left', 'left', 'left'])
  } finally {
    await cleanEd(request)
  }
})

test('(S-4, A-40, review 16, W-7) six rounds with the last paid made a 3-payment split: the warning says the paid round is removed, and it is', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const name = `${EDM}-63`
  const ym = ymAdd(thisYm(), 1)
  const orig: R[] = [0, 1, 2, 3, 4, 5].map((k) => ({ no: k + 1, date: `${ymAdd(ym, k)}-16`, amount: 50_000, state: k === 5 ? 'paid' : 'left', edited: false }))
  try {
    expect((await api(request, 'POST', '/api/spendings', instBody(name, { how: 'installment', payBy: 'card', amount: 300_000, count: 6, rounds: orig }))).status).toBe(201)
    await page.goto('/spend/inst')
    await listItem(page, name).getByRole('button', { name: `${name} 수정` }).first().click()
    const s = sheet(page, `할부 수정 · ${name}`)
    await next(s)
    await grp(s, '내는 방식').getByRole('button', { name: '나눠 내기', exact: true }).click()
    await grp(s, '나눠 낼 횟수').getByRole('button', { name: '3회', exact: true }).click()
    await choose(s.locator('#sp-pay'), { label: '급여 통장' })
    await next(s)
    const w = s.getByTestId('sp-replan')
    await expect(w).toContainText('냄 1개')
    await expect(planRows(s)).toHaveCount(3)
    await expect(planRows(s).locator('td:nth-child(4) > span:first-child')).toHaveText(['남음', '남음', '남음'])
    await s.getByRole('button', { name: '저장', exact: true }).click()
    const q = ask(page)
    await expect(q).toContainText('냄 1개')
    await q.getByRole('button', { name: '다시 계산하고 저장', exact: true }).click()
    await expect(s).toBeHidden()
    const got = await byName(request, '63')
    expect(got).toMatchObject({ how: 'split', count: 3 })
    expect(got.rounds.map((r) => [r.no, r.state])).toEqual([[1, 'left'], [2, 'left'], [3, 'left']])
  } finally {
    await cleanEd(request)
  }
})

test('(S-4, A-41, review 17, W-7) three rounds with the first paid made six: the confirm names the paid round, the saved first round stays paid', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const name = `${EDM}-36`
  const ym = ymAdd(thisYm(), 1)
  const orig: R[] = [0, 1, 2].map((k) => ({ no: k + 1, date: `${ymAdd(ym, k)}-16`, amount: 100_000, state: k === 0 ? 'paid' : 'left', edited: false }))
  try {
    expect((await api(request, 'POST', '/api/spendings', instBody(name, { how: 'installment', payBy: 'card', amount: 300_000, count: 3, rounds: orig }))).status).toBe(201)
    await page.goto('/spend/inst')
    await listItem(page, name).getByRole('button', { name: `${name} 수정` }).first().click()
    const s = sheet(page, `할부 수정 · ${name}`)
    await next(s)
    await grp(s, '할부 개월').getByRole('button', { name: '6개월', exact: true }).click()
    await next(s)
    await expect(s.getByTestId('sp-replan')).toContainText('냄 1개')
    await expect(planRows(s).locator('td:nth-child(4) > span:first-child')).toHaveText(['냄', '남음', '남음', '남음', '남음', '남음'])
    await s.getByRole('button', { name: '저장', exact: true }).click()
    await expect(ask(page)).toContainText('냄 1개')
    await ask(page).getByRole('button', { name: '다시 계산하고 저장', exact: true }).click()
    await expect(s).toBeHidden()
    const got = await byName(request, '36')
    expect(got.count).toBe(6)
    expect(got.rounds.map((r) => r.state)).toEqual(['paid', 'left', 'left', 'left', 'left', 'left'])
  } finally {
    await cleanEd(request)
  }
})

test('(spec 011 S-4) the 할부 detail: each round of the rounds table is one table row on one line (the global .row grid stays off it)', async ({ page, request }) => {
  const name = `${MARK}-rt`
  const m = (n: number) => `${thisYm().slice(0, 4)}-${String(((Number(thisYm().slice(5, 7)) - 1 + n) % 12) + 1).padStart(2, '0')}`
  const body = {
    name, note: '', category: '생활', bought: `${thisYm()}-05`, amount: 300_000, currency: 'KRW', fxRate: null, fxBuffer: null,
    how: 'installment', payBy: 'card', count: 3, fee: 0, interval: null, cancelled: false,
    rounds: [1, 2, 3].map((no) => ({ no, date: `${m(no)}-14`, amount: 100_000, state: 'left', edited: false })),
  }
  await withSpendings(request, [body], async () => {
    await page.goto('/spend/inst')
    await openInst(page, name)
    const rows = page.locator('.spdet .sptbl tbody tr')
    await expect(rows).toHaveCount(3)
    for (let i = 0; i < 3; i++) {
      const row = rows.nth(i)
      expect(await row.evaluate((el) => getComputedStyle(el).display)).toBe('table-row')
      const ys = await row.locator('td').evaluateAll((tds) => tds.map((td) => Math.round(td.getBoundingClientRect().top)))
      expect(new Set(ys).size, `round ${i + 1}: every cell on one line (${ys.join(',')})`).toBe(1)
    }
  })
})
