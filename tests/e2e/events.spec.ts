// 일정 rebuilt from the design (spec 022 R-4, R-5, R-8; worker D). The head (month, CSV, 일정 추가), the month grid and
// the chosen day, the whole month's list, the three tabs of the screen before (달력 · 타임라인 · 부채), and the kit
// dialogs that replaced master's EventEditor, DebtEditor and ScheduleItemEditor: every value the old editors stored is
// saved through the new dialog and read back from the API and the reopened dialog (AGENTS.md: a reshaped input keeps
// every old value) — a one-month, a range, a range ending before it starts, a range into the next year, a typed 시기
// (2027-13, 2027-11~99) and a stored 2027-00 saved unchanged; the state cycle; a debt with principal 0, a typed rate, a
// typed 기타 method and a two-line plan; an own date with its day, direction, weekend rule and note. 일정 추가 asks the
// kind first, then opens that kind's editor on the chosen day. Rows made here carry the run mark and are removed in
// `finally`.
import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test'
import { MARK as RUN } from './helpers'

// It writes rows: only on the throwaway test server (:15174), never the staging stack the user uses.
const TEST_SERVER = 'http://127.0.0.1:15174'
if ((process.env.BASE ?? '') !== TEST_SERVER) throw new Error(`events.spec runs only against ${TEST_SERVER} (BASE=${process.env.BASE ?? 'unset'})`)

const MARK = `${RUN}-ev`

async function api(request: APIRequestContext, method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, data?: unknown) {
  const base = test.info().project.use.baseURL!
  const r = await request.fetch(path, { method, data, headers: { origin: base } })
  return { status: r.status(), json: await r.json().catch(() => null) }
}
type Row = Record<string, unknown> & { id: string }
type State = { events: (Row & { when: string; title: string; kind: string; state: string })[]; debts: (Row & { name: string; principal: number; rate: string; method: string; plan: string })[]; schedules: (Row & { name: string })[]; incomeExtras: (Row & { name: string; date: string; amount: number })[] }
const state = async (request: APIRequestContext) => (await api(request, 'GET', '/api/state')).json as State
const kst = () => new Date().toLocaleString('sv', { timeZone: 'Asia/Seoul' })
const dialog = (page: Page, name: string | RegExp) => page.getByRole('dialog', { name })
async function save(page: Page, name: string, testid: string) {
  const d = dialog(page, name)
  await d.getByTestId(testid).click()
  await expect(d).toBeHidden()
}
/** Pick month `ym` in a kit month field (MonthPicker `field`): open its year, step to the year, press the month. */
async function pickMonth(field: Locator, ym: string) {
  const page = field.page()
  await field.locator('.mptrig').click()
  const pop = page.locator('.mppop')
  await expect(pop).toBeVisible()
  const year = async () => Number((await pop.locator('.mphead b').innerText()).replace(/\D/g, ''))
  for (let d = Number(ym.slice(0, 4)) - (await year()); d !== 0; d += d > 0 ? -1 : 1) {
    await pop.getByRole('button', { name: d > 0 ? '뒤 해' : '앞 해', exact: true }).click()
  }
  await pop.getByRole('button', { name: new RegExp(`^${Number(ym.slice(0, 4))}년 ${Number(ym.slice(5))}월`) }).click()
  await expect(pop).toBeHidden()
}
async function emptyMonth(field: Locator) {
  await field.locator('.mptrig').click()
  await field.page().locator('.mppop').getByRole('button', { name: '비우기', exact: true }).click()
}
async function confirmDelete(page: Page, editor: string) {
  await dialog(page, editor).getByRole('button', { name: '삭제', exact: true }).click()
  const ask = page.getByRole('dialog', { name: /삭제할까요/ })
  const gone = page.waitForResponse((r) => r.request().method() === 'DELETE' && new URL(r.url()).pathname.startsWith('/api/'))
  await ask.getByRole('button', { name: '삭제', exact: true }).click()
  expect((await gone).ok()).toBe(true)
}

test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: 1440, height: 900 }) })

test('(R-4) the head, the grid, the chosen day and the month list are drawn; a day picks the aside; CSV downloads the month', async ({ page }) => {
  await page.goto('/events')
  const root = page.getByTestId('events')
  await expect(root.getByRole('heading', { level: 1 })).toHaveText('일정')
  for (const name of ['달력', '타임라인', '부채']) await expect(root.getByRole('tab', { name: new RegExp(`^${name}`) })).toBeVisible()
  const grid = root.getByRole('group', { name: '이번 달 일정 달력' })
  await expect(grid).toBeVisible()
  const ym = kst().slice(0, 7)
  await grid.locator(`[data-date="${ym}-03"]`).click()
  await expect(grid.locator(`[data-date="${ym}-03"]`)).toHaveAttribute('aria-pressed', 'true')
  await expect(root.getByTestId('events-day').getByRole('heading')).toHaveText(`${Number(ym.slice(5))}월 3일`)
  await expect(root.getByTestId('events-totals').locator('dt')).toHaveText(['들어옴', '보냄', '빠짐', '여유'])
  await expect(root.getByTestId('events-agenda')).toBeVisible()
  const dl = page.waitForEvent('download')
  await root.getByTestId('events-csv').click()
  expect((await dl).suggestedFilename()).toBe(`allot-events-${ym}.csv`)
})

test('(R-5) 일정 추가 → 월 계획: one month, a range, a range ending before it starts, a range into the next year, a cleared end; state cycle; delete asks first', async ({ page, request }) => {
  const mine = async () => (await state(request)).events.filter((e) => e.title.startsWith(MARK))
  try {
    await page.goto('/events')
    const addPlan = async () => {
      await page.getByTestId('events-add').click()
      const add = dialog(page, '일정 추가')
      await add.getByRole('button', { name: '메모', exact: true }).click()
      await add.locator('[data-kind="plan"]').click()
    }
    const cases = [['one', ['2031-03'], '2031-03'], ['rng', ['2031-01', '2031-02'], '2031-01~02'], ['rev', ['2031-05', '2031-03'], '2031-05~03'], ['x', ['2031-12', '2032-02'], '2031-12~2032-02']] as const
    for (const [k, months, when] of cases) {
      await addPlan()
      const d = dialog(page, '이벤트 추가')
      await d.getByLabel('내용').fill(`${MARK}-${k}`)
      if (months.length === 1) await pickMonth(d.getByRole('group', { name: '월', exact: true }), months[0])
      else {
        await d.getByRole('button', { name: '기간', exact: true }).click()
        await pickMonth(d.getByRole('group', { name: '시작 월', exact: true }), months[0])
        await pickMonth(d.getByRole('group', { name: '끝 월', exact: true }), months[1]!)
      }
      await d.getByRole('radio', { name: '대출' }).click()
      await save(page, '이벤트 추가', 'ev-save')
      expect((await mine()).find((e) => e.title === `${MARK}-${k}`)?.when).toBe(when)
    }
    // a cleared end month is "empty": the range is the start month alone (spec 019 S-4, A-41)
    await addPlan()
    const half = dialog(page, '이벤트 추가')
    await half.getByLabel('내용').fill(`${MARK}-half`)
    await half.getByRole('button', { name: '기간', exact: true }).click()
    await pickMonth(half.getByRole('group', { name: '시작 월', exact: true }), '2031-01')
    await pickMonth(half.getByRole('group', { name: '끝 월', exact: true }), '2031-06')
    await emptyMonth(half.getByRole('group', { name: '끝 월', exact: true }))
    await save(page, '이벤트 추가', 'ev-save')
    expect((await mine()).find((e) => e.title === `${MARK}-half`)?.when).toBe('2031-01')
    expect((await mine()).find((e) => e.title === `${MARK}-one`)?.kind).toBe('대출')

    // the 타임라인 tab: reopened, the range is back in its two months; the state chip cycles 예정 → 진행 and is saved
    await page.getByRole('tab', { name: /^타임라인/ }).click()
    await page.getByRole('button', { name: `${MARK}-x 수정` }).first().click() // a range into the next year shows in both years
    const ed = dialog(page, '이벤트 수정')
    await expect(ed.getByRole('group', { name: '시작 월', exact: true }).locator('.mptrig')).toContainText('2031')
    await page.keyboard.press('Escape')
    const row = page.locator('.evrow').filter({ hasText: `${MARK}-one` })
    await row.getByRole('button', { name: /^상태 예정/ }).click()
    await expect(row.getByRole('button', { name: /^상태 진행/ })).toBeVisible()
    await expect.poll(async () => (await mine()).find((e) => e.title === `${MARK}-one`)?.state).toBe('doing')

    // delete asks first; cancel keeps it
    await page.getByRole('button', { name: `${MARK}-one 수정` }).click()
    await dialog(page, '이벤트 수정').getByRole('button', { name: '삭제', exact: true }).click()
    await page.getByRole('dialog', { name: /삭제할까요/ }).getByRole('button', { name: '취소', exact: true }).click()
    expect((await mine()).some((e) => e.title === `${MARK}-one`)).toBe(true)
    await confirmDelete(page, '이벤트 수정')
    expect((await mine()).some((e) => e.title === `${MARK}-one`)).toBe(false)
  } finally {
    for (const e of await mine()) await api(request, 'DELETE', `/api/events/${e.id}`)
  }
})

test('(R-5, A-18) 직접 입력 takes every value the server pattern takes; a stored 2027-00 and an unknown kind open as they are and save unchanged', async ({ page, request }) => {
  const stored = (await api(request, 'POST', '/api/events', { when: '2027-00', kind: '기타 분류', title: `${MARK}-zero`, state: 'done' })).json as { id: string } | null
  const mine = async () => (await state(request)).events.filter((e) => e.title.startsWith(MARK))
  try {
    await page.goto('/events')
    await page.getByRole('tab', { name: /^타임라인/ }).click()
    for (const [k, when] of [['a', '2027-13'], ['b', '2027-11~99']] as const) {
      await page.getByTestId('event-add').click()
      const d = dialog(page, '이벤트 추가')
      await d.getByLabel('내용').fill(`${MARK}-raw${k}`)
      await d.getByRole('button', { name: '직접 입력', exact: true }).click()
      await d.getByLabel('시기 직접 입력').fill(when)
      await save(page, '이벤트 추가', 'ev-save')
      expect((await mine()).find((e) => e.title === `${MARK}-raw${k}`)?.when).toBe(when)
    }
    // not the pattern: still refused, with the reason
    await page.getByTestId('event-add').click()
    const bad = dialog(page, '이벤트 추가')
    await bad.getByLabel('내용').fill(`${MARK}-rawbad`)
    await bad.getByRole('button', { name: '직접 입력', exact: true }).click()
    await bad.getByLabel('시기 직접 입력').fill('soon')
    await bad.getByTestId('ev-save').click()
    await expect(bad.getByRole('alert')).toBeVisible()
    await page.keyboard.press('Escape')
    // the stored one: 2027-00 as text, its own kind still chosen, saved unchanged
    await page.getByRole('button', { name: `${MARK}-zero 수정` }).click()
    const z = dialog(page, '이벤트 수정')
    await expect(z.getByLabel('시기 직접 입력')).toHaveValue('2027-00')
    await expect(z.getByRole('radio', { name: '기타 분류' })).toHaveAttribute('aria-checked', 'true')
    await save(page, '이벤트 수정', 'ev-save')
    const back = (await mine()).find((e) => e.id === stored!.id)!
    expect([back.when, back.kind, back.state]).toEqual(['2027-00', '기타 분류', 'done'])
  } finally {
    for (const e of await mine()) await api(request, 'DELETE', `/api/events/${e.id}`)
  }
})

test('(R-5) 부채: principal 0 and pasted digits, a typed rate or none, 기타 with its text, a two-line plan; reopened as saved; the chosen method pressed again clears it', async ({ page, request }) => {
  const mine = async () => (await state(request)).debts.filter((d) => d.name.startsWith(MARK))
  try {
    await page.goto('/events')
    await page.getByRole('tab', { name: /^부채/ }).click()
    const make = async (name: string, principal: string, rate: string, method?: string, other?: string, plan?: string) => {
      await page.getByTestId('debt-add').click()
      const d = dialog(page, '부채 추가')
      await d.getByLabel('항목').fill(name)
      await d.getByLabel('원금').fill(principal)
      await d.getByTestId('db-next').click()
      if (rate) await d.getByLabel('금리').fill(rate)
      if (method) await d.getByRole('radio', { name: method, exact: true }).click()
      if (other) await d.getByLabel('상환 방식 직접 입력').fill(other)
      if (plan) await d.getByLabel('계획').fill(plan)
      await save(page, '부채 추가', 'db-save')
    }
    await make(`${MARK}-a`, '0', '변동 (CD+1.5)', '기타', '체증식', '매달 상환\n둘째 줄')
    await make(`${MARK}-b`, '4,000,000', '4.2', '원리금 균등')
    await make(`${MARK}-c`, '1000', '')
    const by = async (n: string) => (await mine()).find((d) => d.name === `${MARK}-${n}`)!
    const a = await by('a')
    expect([a.principal, a.rate, a.method, a.plan]).toEqual([0, '변동 (CD+1.5)', '체증식', '매달 상환\n둘째 줄'])
    const b = await by('b')
    expect([b.principal, b.rate]).toEqual([4000000, '4.2'])
    expect(b.method).not.toBe('')
    expect([(await by('c')).principal, (await by('c')).rate, (await by('c')).method]).toEqual([1000, '', ''])
    const list = page.getByTestId('events-debts')
    await expect(list.getByRole('button', { name: `${MARK}-b 수정` })).toContainText('4.2%')
    await expect(list.getByRole('button', { name: `${MARK}-a 수정` })).toContainText('체증식')
    // reopened: the text is back; the chosen method pressed again clears it (as before)
    await list.getByRole('button', { name: `${MARK}-a 수정` }).click()
    let d = dialog(page, '부채 수정')
    await d.getByTestId('db-next').click()
    await expect(d.getByLabel('금리')).toHaveValue('변동 (CD+1.5)')
    await expect(d.getByLabel('상환 방식 직접 입력')).toHaveValue('체증식')
    await page.keyboard.press('Escape')
    await list.getByRole('button', { name: `${MARK}-b 수정` }).click()
    d = dialog(page, '부채 수정')
    await d.getByTestId('db-next').click()
    await d.getByRole('radio', { name: '원리금 균등', exact: true }).click()
    await save(page, '부채 수정', 'db-save')
    expect((await by('b')).method).toBe('')
    await list.getByRole('button', { name: `${MARK}-c 수정` }).click()
    await confirmDelete(page, '부채 수정')
    expect((await mine()).some((x) => x.name === `${MARK}-c`)).toBe(false)
  } finally {
    for (const d of await mine()) await api(request, 'DELETE', `/api/debts/${d.id}`)
  }
})

test('(R-4) 일정 추가 opens the kind\'s own editor on the chosen day: money that came in once on that date, an own date on that day with every field', async ({ page, request }) => {
  const extras = async () => (await state(request)).incomeExtras.filter((x) => x.name.startsWith(MARK))
  const own = async () => (await state(request)).schedules.filter((x) => x.name.startsWith(MARK)) as (Row & { name: string; day: number; direction: string; shift: string; note: string; accountId: string | null })[]
  try {
    await page.goto('/events')
    const ym = kst().slice(0, 7)
    await page.getByRole('group', { name: '이번 달 일정 달력' }).locator(`[data-date="${ym}-12"]`).click()
    await page.getByTestId('events-add').click()
    let add = dialog(page, '일정 추가')
    await expect(add).toContainText(`${Number(ym.slice(5))}월 12일`)
    await add.locator('[data-kind="extra"]').click()
    const ex = dialog(page, '기타 수입 적기')
    await ex.getByTestId('ex-name').fill(`${MARK}-in`)
    await ex.getByTestId('ex-amount').locator('input').fill('30000')
    await ex.getByRole('button', { name: '저장', exact: true }).click()
    await expect(ex).toBeHidden()
    const x = (await extras())[0]!
    expect([x.date, x.amount]).toEqual([`${ym}-12`, 30000])
    await expect(page.getByTestId('events-day')).toContainText(`${MARK}-in`)

    await page.getByTestId('events-add').click()
    add = dialog(page, '일정 추가')
    await add.getByRole('button', { name: '메모', exact: true }).click()
    await add.locator('[data-kind="schedule"]').click()
    const si = dialog(page, '기준 일정 추가')
    await si.getByLabel('이름').fill(`${MARK}-own`)
    await si.getByRole('button', { name: '들어오는 돈', exact: true }).click()
    await si.getByRole('button', { name: '미룸', exact: true }).click()
    await si.getByLabel('메모').fill('메모 한 줄')
    await save(page, '기준 일정 추가', 'si-save')
    const s = (await own())[0]!
    expect([s.day, s.direction, s.shift, s.note, s.accountId]).toEqual([12, 'in', 'after', '메모 한 줄', null])
  } finally {
    for (const e of await extras()) await api(request, 'DELETE', `/api/income-extras/${e.id}`)
    for (const e of await own()) await api(request, 'DELETE', `/api/schedules/${e.id}`)
  }
})
