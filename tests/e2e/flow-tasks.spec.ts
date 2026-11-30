// spec 019 V-10 (W-16): what the user asked for at the rc.2 screen check, done as tasks through the screen, not measured
// as pixels. Made-up data shaped like a real user's (flow-tasks-data.ts): a salary account the salary comes into,
// seven fixed targets with other amounts in two phases, a saving target with nothing this month, a target kept in the
// salary account, a hub account whose target sends 나가는 만큼, a housing-subscription account, a subscription paid from
// the hub. At 1519×798 (the user's PC):
//   (1) the hub → housing transfer is made from the map (the hub's card → 이어서 보내기)
//   (6) the hub's 나가는 만큼 target then gets what leaves the hub (the transfer 100,000 and the subscription paid from it
//       13,000) and the hub keeps nothing
//   (2) a target's sending account changes to the hub: last month exactly as it was, one regular transfer per phase with
//       that phase's amount from this month, one change set; one revert in the history brings it all back
//   (3) the saving target with nothing this month is on neither the map nor 현황, and is under '이번 달에 없음'
//   (4) the money kept in the salary account is merged into the left over: the left over grows by that much
//   (5) an account's icon changes, and the map and 현황 draw it
//   (7) the regular transfer, phase, target and account dialogs do not scroll
//   (8) the box stays below the head bar when the page scrolls
// It changes the settings and the seed's phase (put back at the end), so it runs only on a throwaway server.
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { MARK as RUN, choose, fillMonth, sheet } from './helpers'
import { box, editTarget } from './flow-helpers'
import { makeTaskData, makeW18Data, type TaskData, type W18Data } from './flow-tasks-data'

const THROWAWAY = ['http://127.0.0.1:15174', 'http://127.0.0.1:15184']
if (!THROWAWAY.includes(process.env.BASE ?? '')) throw new Error(`flow-tasks.spec runs only against ${THROWAWAY.join(' or ')} (BASE=${process.env.BASE ?? 'unset'})`)

const MARK = `${RUN}-ft`
type State = {
  targets: { id: string; name: string; kind: string; accountId?: string | null; amountMode?: string; fromYm?: string | null; stopYm?: string | null }[]
  transfers: { id: string; name: string; fromAccountId: string; toAccountId: string; amount: number; day: number; fromYm: string; stopYm: string | null }[]
  phases: { id: string; amounts: Record<string, number> }[]
  accounts: { id: string; name: string; icon?: string | null }[]
}
async function state(request: APIRequestContext): Promise<State> {
  const base = test.info().project.use.baseURL!
  return (await (await request.fetch('/api/state', { headers: { origin: base } })).json()) as State
}
const won = (n: number) => `₩${n.toLocaleString('en-US')}`
const card = (page: Page, id: string) => page.locator(`.dcanvas [data-node="${id}"]`)
async function openFlow(page: Page) {
  await page.goto('/flow')
  await page.locator('[data-node="pay"]').first().waitFor()
}
/** The dialog's body has nothing to scroll (S-20). */
async function noScroll(page: Page, what: string) {
  const m = await page.locator('.modal').last().evaluate((el) => { const b = el.querySelector('.body') as HTMLElement; return { s: b.scrollHeight, c: b.clientHeight } })
  expect(m.s, `${what}: the body scrolls (${m.s} > ${m.c})`).toBeLessThanOrEqual(m.c + 1)
}

let d: TaskData
test.describe.serial('V-10 tasks on 돈의 흐름', () => {
  test.beforeAll(async ({ request }) => { d = await makeTaskData(request, test.info().project.use.baseURL!, MARK) })
  test.afterAll(async ({ request }) => { await d?.drop(request) })
  test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: 1519, height: 798 }) })

  test('(1) another account → the housing account, made from the map; (6) 나가는 만큼 = what leaves that account', async ({ page, request }) => {
    await openFlow(page)
    const hub = card(page, `t:${d.tg.hub}`)
    // only the subscription paid from the hub leaves it yet (13,000; the subscription transfer goes to no account, so
    // 나가는 만큼 brings it — rc2-7c, review rc2-r4 F-5)
    await expect(hub).toContainText(won(13_000))
    await page.getByTestId('add-send').click()
    const ed = sheet(page, '새로 보내기')
    await choose(ed.locator('#tr-from'), d.acc.hub)
    await choose(ed.locator('#tr-to'), d.acc.house)
    await expect(ed.locator('#tr-name')).toHaveValue(d.names.acc.house) // the name follows the account it goes to
    await ed.locator('#tr-name').fill(`${MARK} 청약 넣기`)
    await ed.locator('#tr-amount').fill('100000')
    await choose(ed.locator('#tr-day'), { label: '매달 27일' })
    await ed.getByRole('button', { name: '추가', exact: true }).click()
    await expect(ed).toHaveCount(0)
    const x = (await state(request)).transfers.find((t) => t.name === `${MARK} 청약 넣기`)
    expect(x).toMatchObject({ fromAccountId: d.acc.hub, toAccountId: d.acc.house, amount: 100_000, day: 27, fromYm: d.ym })
    // on the map: the transfer after the hub's card, and the hub's card gets what leaves it (6)
    await expect(card(page, `tr:${x!.id}`)).toContainText(d.names.acc.house)
    await expect(hub).toContainText(won(113_000))
    await hub.click()
    await expect(box(page)).toContainText('나가는 만큼')
    await expect(box(page).locator('.kv.tot').filter({ hasText: '남는 돈' })).toContainText(won(0))
  })

  test('(2) a target\'s sending account changes to another account — past months as they were, every phase\'s amount kept — and one revert brings it back', async ({ page, request }) => {
    const restOf = async () => Number((await page.getByTestId('kpi-rest').locator('.num').first().innerText()).replace(/[^\d−-]/g, '').replace('−', '-'))
    const look = async (ym: string) => {
      await page.goto(`/flow?ym=${ym}`)
      await page.locator('[data-node="pay"]').first().waitFor()
      return { rest: await restOf(), trip: (await card(page, `t:${d.tg.trip}`).count()) ? await card(page, `t:${d.tg.trip}`).locator('.namt').innerText() : null }
    }
    const prevBefore = await look(d.prevYm)
    expect(prevBefore.trip).toBe(won(150_000))
    const before = await state(request)
    await openFlow(page)
    const trip = card(page, `t:${d.tg.trip}`)
    await expect(trip).toContainText(won(150_000))
    await trip.click()
    await box(page).getByTestId('change-from').click()
    const ed = sheet(page, `${d.names.tg.trip} · 보내는 통장 바꾸기`)
    await choose(ed.locator('#ch-from'), d.acc.hub)
    // the dialog says what happens: from this month, one transfer per phase with that phase's amount, the target kept
    const plan = ed.getByTestId('change-plan')
    await expect(plan).toContainText('그 전의 달은 지금 그대로예요')
    await expect(plan.locator('[data-run]')).toHaveText([new RegExp(`${won(150_000)}$`), new RegExp(`${won(100_000)}$`)])
    await expect(plan).toContainText('지우지 않고')
    await ed.getByRole('button', { name: '바꾸기', exact: true }).click()
    await expect(ed).toHaveCount(0)
    const mid = await state(request)
    expect(mid.targets.find((t) => t.id === d.tg.trip)).toMatchObject({ name: d.names.tg.trip, accountId: d.acc.trip, stopYm: d.ym })
    const xs = mid.transfers.filter((t) => t.name === d.names.tg.trip).sort((a, b) => (a.fromYm < b.fromYm ? -1 : 1))
    expect(xs.map((x) => ({ from: x.fromAccountId, to: x.toAccountId, amount: x.amount, fromYm: x.fromYm, stopYm: x.stopYm }))).toEqual([
      { from: d.acc.hub, to: d.acc.trip, amount: 150_000, fromYm: d.ym, stopYm: d.nextYm },
      { from: d.acc.hub, to: d.acc.trip, amount: 100_000, fromYm: d.nextYm, stopYm: null },
    ])
    // this month: no target card, the transfer from the hub with this phase's amount; the hub's 나가는 만큼 grows with it
    await expect(trip).toHaveCount(0)
    await expect(card(page, `tr:${xs[0]!.id}`)).toContainText(won(150_000))
    await expect(card(page, `t:${d.tg.hub}`)).toContainText(won(263_000))
    // last month exactly as it was; next month the next phase's amount
    expect(await look(d.prevYm)).toEqual(prevBefore)
    await page.goto(`/flow?ym=${d.nextYm}`)
    await expect(card(page, `tr:${xs[1]!.id}`)).toContainText(won(100_000))
    await expect(card(page, `t:${d.tg.trip}`)).toHaveCount(0)
    // one revert in the history
    await page.goto('/history')
    const first = page.getByRole('list', { name: '변경 목록' }).getByRole('listitem').first()
    await first.getByRole('button', { name: '되돌리기', exact: true }).click()
    await sheet(page, '이 변경을 되돌릴까요?').getByRole('button', { name: '되돌리기', exact: true }).click()
    await expect(page.getByRole('status').filter({ hasText: /되돌렸어요/ })).toBeVisible()
    const after = await state(request)
    expect(after.targets.find((t) => t.id === d.tg.trip)).toMatchObject({ name: d.names.tg.trip, accountId: d.acc.trip, stopYm: null })
    expect(after.transfers.some((t) => t.name === d.names.tg.trip)).toBe(false)
    for (const p of before.phases) expect(after.phases.find((x) => x.id === p.id)!.amounts).toEqual(p.amounts)
    await openFlow(page)
    await expect(card(page, `t:${d.tg.trip}`)).toContainText(won(150_000))
  })

  test('(2b) a regular transfer moves back to the pay account: last month as it was, a fixed target with its amount in every phase from this month; one revert', async ({ page, request }) => {
    const restOf = async () => Number((await page.getByTestId('kpi-rest').locator('.num').first().innerText()).replace(/[^\d−-]/g, '').replace('−', '-'))
    await page.goto(`/flow?ym=${d.prevYm}`)
    await page.locator('[data-node="pay"]').first().waitFor()
    const prevRest = await restOf()
    const before = await state(request)
    const x = before.transfers.find((t) => t.name === `${MARK} 청약 넣기`)!
    await openFlow(page)
    await card(page, `tr:${x.id}`).click()
    await box(page).getByTestId('change-from').click()
    const ed = sheet(page, `${x.name} · 보내는 통장 바꾸기`)
    await choose(ed.locator('#ch-from'), 'pay')
    await expect(ed.getByTestId('change-plan')).toContainText(`매달 ${won(100_000)}`)
    await ed.getByRole('button', { name: '바꾸기', exact: true }).click()
    await expect(ed).toHaveCount(0)
    const mid = await state(request)
    const tg = mid.targets.find((t) => t.name === x.name)!
    expect(tg).toMatchObject({ kind: 'fixed', accountId: d.acc.house, fromYm: d.ym, stopYm: null })
    expect(mid.transfers.some((t) => t.id === x.id)).toBe(false) // it started this month: nothing of it is left before
    expect(mid.phases.find((p) => p.id === d.phase.now)!.amounts[tg.id]).toBe(100_000)
    expect(mid.phases.find((p) => p.id === d.phase.next)!.amounts[tg.id]).toBe(100_000)
    await openFlow(page)
    await expect(card(page, `t:${tg.id}`)).toContainText(won(100_000))
    await page.goto(`/flow?ym=${d.prevYm}`)
    await page.locator('[data-node="pay"]').first().waitFor()
    expect(await restOf(), 'last month\'s left over as it was').toBe(prevRest)
    await expect(card(page, `t:${tg.id}`)).toHaveCount(0)
    await page.goto('/history')
    const first = page.getByRole('list', { name: '변경 목록' }).getByRole('listitem').first()
    await first.getByRole('button', { name: '되돌리기', exact: true }).click()
    await sheet(page, '이 변경을 되돌릴까요?').getByRole('button', { name: '되돌리기', exact: true }).click()
    await expect(page.getByRole('status').filter({ hasText: /되돌렸어요/ })).toBeVisible()
    const after = await state(request)
    expect(after.transfers.find((t) => t.id === x.id)).toMatchObject({ amount: 100_000, fromAccountId: d.acc.hub, toAccountId: d.acc.house })
    expect(after.targets.some((t) => t.name === x.name)).toBe(false)
    for (const p of before.phases) expect(after.phases.find((y) => y.id === p.id)!.amounts).toEqual(p.amounts)
  })

  test('(2c) a target with 10 adjusted months, not one after another, changes its sending account in one go; one revert', async ({ page, request }) => {
    const base = test.info().project.use.baseURL!
    const ymAdd = (ym: string, n: number) => { const [y, m] = ym.split('-').map(Number) as [number, number]; const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }
    const months = Array.from({ length: 10 }, (_, i) => ymAdd(d.ym, 1 + 2 * i)) // every other month from next month
    const made: string[] = []
    try {
      for (const [i, ym] of months.entries()) {
        const r = await request.fetch('/api/month-adjusts', { method: 'POST', data: { ym, targetId: d.tg.trip, amount: 10_000 + i * 1_000, reason: `${MARK} adj` }, headers: { origin: base } })
        expect(r.status()).toBe(201)
        made.push((await r.json()).id)
      }
      const before = await state(request)
      await openFlow(page)
      await card(page, `t:${d.tg.trip}`).click()
      await box(page).getByTestId('change-from').click()
      const ed = sheet(page, `${d.names.tg.trip} · 보내는 통장 바꾸기`)
      await choose(ed.locator('#ch-from'), d.acc.hub)
      // this month, then each adjusted month and the phase's amount between them: 21 transfers (review rc2-r4 F-3: 22 changes)
      await expect(ed.getByTestId('change-plan').locator('[data-run]')).toHaveCount(21)
      await ed.getByRole('button', { name: '바꾸기', exact: true }).click()
      await expect(ed).toHaveCount(0)
      const mid = await state(request)
      expect(mid.targets.find((t) => t.id === d.tg.trip)).toMatchObject({ stopYm: d.ym })
      const xs = mid.transfers.filter((t) => t.name === d.names.tg.trip)
      expect(xs).toHaveLength(21)
      // each adjusted month: one transfer of exactly that month with its amount
      for (const [i, ym] of months.entries()) {
        expect(xs.filter((x) => x.fromYm <= ym && (x.stopYm === null || ym < x.stopYm)).map((x) => [x.fromYm, x.stopYm, x.amount]), ym).toEqual([[ym, ymAdd(ym, 1), 10_000 + i * 1_000]])
      }
      await page.goto('/history')
      const first = page.getByRole('list', { name: '변경 목록' }).getByRole('listitem').first()
      await first.getByRole('button', { name: '되돌리기', exact: true }).click()
      await sheet(page, '이 변경을 되돌릴까요?').getByRole('button', { name: '되돌리기', exact: true }).click()
      await expect(page.getByRole('status').filter({ hasText: /되돌렸어요/ })).toBeVisible()
      const after = await state(request)
      expect(after.transfers.some((t) => t.name === d.names.tg.trip)).toBe(false)
      expect(after.targets.find((t) => t.id === d.tg.trip)).toMatchObject({ stopYm: null })
      expect(after.transfers.length).toBe(before.transfers.length)
    } finally {
      for (const id of made) await request.fetch(`/api/month-adjusts/${id}`, { method: 'DELETE', headers: { origin: base } })
    }
  })

  test('(3) the saving target with nothing this month is on neither the map nor 현황, and is under 이번 달에 없음', async ({ page }) => {
    await openFlow(page)
    await expect(card(page, `t:${d.tg.save}`)).toHaveCount(0)
    const fold = box(page).getByTestId('absent')
    await expect(fold).toContainText('이번 달에 없음')
    await fold.getByTestId('absent-toggle').click()
    const row = fold.getByTestId('absent-row').filter({ hasText: d.names.tg.save })
    await expect(row).toBeVisible()
    // it can be changed from there
    await row.getByRole('button', { name: `${d.names.tg.save} 고치기` }).click()
    await expect(sheet(page, '분배 대상 수정').locator('#tg-name')).toHaveValue(d.names.tg.save)
    await sheet(page, '분배 대상 수정').getByRole('button', { name: '취소', exact: true }).click()
    // next month (its phase has an amount) it is on the map
    await page.goto(`/flow?ym=${d.nextYm}`)
    await expect(card(page, `t:${d.tg.save}`)).toContainText(won(300_000))
    // 현황 of this month lists no row for it
    await page.goto('/')
    await page.getByRole('tab', { name: '이번 달' }).waitFor()
    await expect(page.locator('.srow').filter({ hasText: d.names.tg.rent })).toBeVisible()
    await expect(page.locator('.srow').filter({ hasText: d.names.tg.save })).toHaveCount(0)
  })

  test('(4) the money kept in the salary account merges into the left over from this month; last month stays as it was', async ({ page, request }) => {
    const restOf = async () => Number((await page.getByTestId('kpi-rest').locator('.num').first().innerText()).replace(/[^\d−-]/g, '').replace('−', '-'))
    await page.goto(`/flow?ym=${d.prevYm}`)
    await page.locator('[data-node="pay"]').first().waitFor()
    const prevRest = await restOf()
    await openFlow(page)
    const rest = await restOf()
    // it is not a card of its own: the pay card holds it
    await expect(card(page, `t:${d.tg.keep}`)).toHaveCount(0)
    await expect(card(page, 'pay').getByTestId('kept-line')).toBeVisible()
    await card(page, 'pay').click()
    const row = box(page).getByTestId('kept-row').filter({ hasText: d.names.tg.keep })
    await expect(row).toContainText(won(300_000))
    await row.getByRole('button', { name: `${d.names.tg.keep} 여유로 합치기` }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: '합치기', exact: true }).click()
    await expect.poll(restOf).toBe(rest + 300_000)
    // rc2-7c (review rc2-r4 F-1): the target stops at this month instead of going
    expect((await state(request)).targets.find((t) => t.id === d.tg.keep)).toMatchObject({ stopYm: d.ym })
    await page.goto(`/flow?ym=${d.prevYm}`)
    await page.locator('[data-node="pay"]').first().waitFor()
    expect(await restOf(), 'last month\'s left over as it was').toBe(prevRest)
  })

  test('(5) an account\'s icon changes, and the map and 현황 draw it', async ({ page, request }) => {
    await page.goto('/flow?tab=accounts')
    await page.getByTestId('accounts-table').waitFor()
    await page.getByRole('button', { name: `통장 수정 · ${d.names.acc.rent}` }).click()
    const ed = sheet(page, '통장 수정')
    await ed.getByTestId('icon-change').click()
    await page.getByRole('radio', { name: '집' }).click()
    await expect(ed.getByTestId('icon-current')).toHaveText('집')
    await ed.getByRole('button', { name: '다음', exact: true }).click()
    await ed.getByRole('button', { name: '저장', exact: true }).click()
    await expect(ed).toHaveCount(0)
    expect((await state(request)).accounts.find((a) => a.id === d.acc.rent)?.icon).toBe('home')
    await expect(page.getByTestId('accounts-table').locator('tr').filter({ hasText: d.names.acc.rent }).locator('[data-icon]')).toHaveAttribute('data-icon', 'k-home')
    await openFlow(page)
    await expect(card(page, `t:${d.tg.rent}`).locator('.ntile')).toHaveAttribute('data-icon', 'k-home')
    await page.goto('/')
    await page.getByRole('tab', { name: '이번 달' }).waitFor()
    await expect(page.locator('.srow').filter({ hasText: d.names.tg.rent }).locator('.tile')).toHaveAttribute('data-icon', 'k-home')
  })

  test('(7) at 1519×798 the transfer, phase, target and account dialogs do not scroll', async ({ page }) => {
    await openFlow(page)
    await box(page).getByTestId('sched-transfer').filter({ hasText: d.names.acc.hub }).first().click()
    await page.locator('.modal').waitFor()
    await noScroll(page, '정기 이체')
    await page.keyboard.press('Escape')
    await box(page).getByTestId('phase-row').first().click()
    await box(page).getByRole('button', { name: /구간 수정/ }).click()
    await page.locator('.modal').waitFor()
    await noScroll(page, '구간')
    await page.keyboard.press('Escape')
    await openFlow(page)
    await card(page, `t:${d.tg.rent}`).click()
    await box(page).getByRole('button', { name: `${d.names.tg.rent} 고치기` }).click()
    await page.locator('.modal').waitFor()
    await noScroll(page, '분배 대상')
    await page.getByTestId('icon-change').click()
    await noScroll(page, '분배 대상 (아이콘 고르기 열림)')
    await page.keyboard.press('Escape')
    await expect(page.locator('.modal')).toHaveCount(1) // Esc closed the icon card only
    await page.keyboard.press('Escape')
    await page.goto('/flow?tab=accounts')
    await page.getByTestId('accounts-table').waitFor()
    await page.getByRole('button', { name: `통장 수정 · ${d.names.acc.hub}` }).click()
    await page.locator('.modal').waitFor()
    await noScroll(page, '통장 (1단계)')
    await page.locator('.modal').getByRole('button', { name: '다음', exact: true }).click()
    await noScroll(page, '통장 (2단계)')
    await page.keyboard.press('Escape')
    await openFlow(page)
    await page.getByTestId('add-send').click()
    await page.locator('.modal').waitFor()
    await noScroll(page, '새로 보내기 (급여 통장)')
    await choose(page.locator('#tr-from'), d.acc.hub)
    await noScroll(page, '새로 보내기 (다른 통장)')
  })

  test('(8) the box stays below the head bar when the page scrolls', async ({ page }) => {
    await openFlow(page)
    await card(page, `t:${d.tg.hub}`).click()
    for (const y of [300, 700, 1400]) {
      await page.evaluate((v) => window.scrollTo(0, v), y)
      await page.waitForTimeout(100)
      const head = await page.locator('.topbar').evaluate((el) => el.getBoundingClientRect().bottom)
      const top = await page.locator('.fside').evaluate((el) => el.getBoundingClientRect().top)
      expect(top, `scrolled ${y}px: the box's top ${top} is under the head bar (${head})`).toBeGreaterThanOrEqual(head)
    }
  })
})

// spec 019 S-23, S-24 (W-17), the second screen check: a subscriptions account that takes the subscription transfer, pays
// a card (₩123,000 this month) and sends a regular transfer of ₩100,000 on to a savings account. What the
// subscriptions target also sends is the user's choice; the card bill is its own card; a regular transfer gets an icon.
//   (a) only the fee: the card bill is its own card, sent from the salary account (off the left over), with its choice
//   (b) 'card bill' ticked on the target: its amount = fee + card bill, the left over the same
//   (c) 'regular transfers' ticked too: + the transfer, the left over lower by it
//   (d) both unticked (the card bill through the box's choice, the transfers in the dialog): back to (a)
//   (e) a regular transfer gets an icon in its dialog; the map draws it; its other values stay as saved
//   (f) rc2-8d: the card bill's box names the card and its paying account, and changes that account in place; the card
//       bill moves to the new account's card, and back
test.describe.serial('W-17 a transfer\'s icon; a card bill\'s paying account changed in place', () => {
  let e: TaskData
  let subsAcc = ''
  let subsTarget = ''
  let madeTarget = false
  let oldTarget: Record<string, unknown> | null = null
  let xfer = ''
  let cardId = ''
  const made: [string, string][] = []
  test.beforeAll(async ({ request }) => {
    const base = test.info().project.use.baseURL!
    e = await makeTaskData(request, base, `${MARK}-w17`)
    const call = async (method: string, path: string, data?: unknown) => {
      const r = await request.fetch(path, { method, data, headers: { origin: base } })
      const json = await r.json().catch(() => null)
      if (r.status() >= 400) throw new Error(`${method} ${path} → ${r.status()} ${JSON.stringify(json)}`)
      return json
    }
    const st0 = await call('GET', '/api/state')
    // the calendar month, so this month's refill counts in it
    await call('PUT', '/api/settings', { ...st0.settings, monthBasis: 'calendar', monthBasisCardId: null })
    subsAcc = (await call('POST', '/api/accounts', { name: `${e.mark} 구독 통장`, role: '', inflow: '', outflow: '', bank: '□□은행', buffer: 500_000 })).id
    cardId = (await call('POST', '/api/cards', { name: `${e.mark} 카드`, last4: '', accountId: subsAcc, billingDay: null, note: '' })).id
    made.push(['/api/cards', cardId])
    // a buffer use refilled on the 15th of this month: 123,000 of card money paid through the subscriptions account
    const sp = await call('POST', '/api/spendings', {
      name: `${e.mark} 카드 지출`, note: '', category: 'etc', bought: `${e.ym}-02`, amount: 123_000, currency: 'KRW', fxRate: null, fxBuffer: null,
      how: 'buffer', payBy: 'card', count: 1, fee: 0, interval: null, cancelled: false, cardId, refillFrom: `${e.ym}-15`,
      rounds: [{ no: 1, date: `${e.ym}-15`, amount: 123_000, state: 'left', edited: false }],
    })
    made.unshift(['/api/spendings', sp.id])
    xfer = (await call('POST', '/api/transfers', { name: `${e.mark} 적금 넣기`, fromAccountId: subsAcc, toAccountId: e.acc.save, amount: 100_000, day: 20, fromYm: e.ym, stopYm: null, shift: 'after', note: 'memo-e' })).id
    const subs = (st0.targets as { id: string; kind: string }[]).find((x) => x.kind === 'subscriptions') as Record<string, unknown> | undefined
    if (subs) {
      oldTarget = subs
      subsTarget = subs.id as string
      const { id: _id, ...body } = subs
      await call('PUT', `/api/targets/${subsTarget}`, { ...body, accountId: subsAcc })
    } else {
      subsTarget = (await call('POST', '/api/targets', { name: `${e.mark} 구독 이체액`, kind: 'subscriptions', accountId: subsAcc })).id
      madeTarget = true
    }
  })
  test.afterAll(async ({ request }) => {
    const base = test.info().project.use.baseURL!
    const call = (method: string, path: string, data?: unknown) => request.fetch(path, { method, data, headers: { origin: base } })
    if (oldTarget) { const { id, ...body } = oldTarget; await call('PUT', `/api/targets/${id as string}`, body) }
    if (madeTarget) await call('DELETE', `/api/targets/${subsTarget}`)
    for (const [p, id] of made) await call('DELETE', `${p}/${id}`)
    await e?.drop(request) // also the account, its transfer, and the settings as they were
  })
  test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: 1519, height: 798 }) })

  // W-18 (S-26): (a)–(d), the also-send chips and the card bill's carrier choice, went with them; 나가는 만큼 replaces
  // them — the 'W-18' tasks below
  test('(e) a regular transfer gets an icon in its dialog; the map draws it; everything else it had stays', async ({ page, request }) => {
    const before = (await state(request)).transfers.find((x) => x.id === xfer)!
    await openFlow(page)
    await expect(card(page, `tr:${xfer}`).locator('.ntile')).toHaveAttribute('data-icon', 'wallet') // the receiving account's (a plain one: a wallet) until it has its own
    await card(page, `tr:${xfer}`).click()
    await box(page).getByRole('button', { name: /고치기$/ }).first().click()
    const ed = sheet(page, '정기 이체 수정')
    await noScroll(page, '정기 이체 (아이콘)')
    await ed.getByTestId('icon-change').click()
    await page.getByRole('radio', { name: '여행', exact: true }).click()
    await ed.getByRole('button', { name: '저장', exact: true }).click()
    await expect(ed).toHaveCount(0)
    const after = (await state(request)).transfers.find((x) => x.id === xfer) as typeof before & { icon?: string; note?: string; shift?: string }
    expect(after).toMatchObject({ ...before, icon: 'plane' })
    expect(after).toMatchObject({ amount: 100_000, day: 20, shift: 'after', note: 'memo-e', fromYm: e.ym, stopYm: null })
    await expect(card(page, `tr:${xfer}`).locator('.ntile')).toHaveAttribute('data-icon', 'plane')
    await page.reload()
    await page.locator('[data-node="pay"]').first().waitFor()
    await expect(card(page, `tr:${xfer}`).locator('.ntile')).toHaveAttribute('data-icon', 'plane')
  })

  test('(f) the card bill\'s box names the card and where it is paid from, and changes that account in place; the card bill moves, and back', async ({ page, request }) => {
    const cardName = `${e.mark} 카드`
    const before = (await (await request.fetch('/api/state', { headers: { origin: test.info().project.use.baseURL! } })).json()).cards.find((c: { id: string }) => c.id === cardId)
    await openFlow(page)
    // W-18 (S-27): the card's own card `cd:{card}` (was the account's card bill `po:{account}`)
    await card(page, `cd:${cardId}`).click()
    const row = box(page).locator(`[data-testid="bill-card"][data-card="${cardId}"]`)
    await expect(row).toContainText(cardName)
    await expect(row.getByTestId('bill-card-account')).toHaveText(`결제 통장: ${e.mark} 구독 통장`)
    await row.getByRole('button', { name: `${cardName} 결제 통장 바꾸기` }).click()
    const dlg = sheet(page, `${cardName} · 결제 통장 바꾸기`)
    await expect(dlg.locator('#cp-acc')).toContainText(`${e.mark} 구독 통장`) // the current one chosen
    await choose(dlg.locator('#cp-acc'), e.acc.hub)
    await dlg.getByRole('button', { name: '저장', exact: true }).click()
    await expect(dlg).toHaveCount(0)
    const moved = (await (await request.fetch('/api/state', { headers: { origin: test.info().project.use.baseURL! } })).json()).cards.find((c: { id: string }) => c.id === cardId)
    expect(moved).toEqual({ ...before, accountId: e.acc.hub }) // nothing else of the card changed
    // the map: the card bill now leaves the hub (W-18: the same card, its box names the hub — was po:{hub} / po:{subs})
    await expect(card(page, `cd:${cardId}`)).toContainText(won(123_000))
    expect(await card(page, `cd:${cardId}`).getAttribute('data-node')).toBe(`cd:${cardId}`)
    await card(page, `cd:${cardId}`).click()
    await expect(box(page).locator(`[data-testid="bill-card"][data-card="${cardId}"]`).getByTestId('bill-card-account')).toHaveText(`결제 통장: ${e.names.acc.hub}`)
    // and back
    await box(page).getByRole('button', { name: `${cardName} 결제 통장 바꾸기` }).click()
    await choose(sheet(page, `${cardName} · 결제 통장 바꾸기`).locator('#cp-acc'), subsAcc)
    await sheet(page, `${cardName} · 결제 통장 바꾸기`).getByRole('button', { name: '저장', exact: true }).click()
    await expect(card(page, `cd:${cardId}`)).toContainText(won(123_000))
    await card(page, `cd:${cardId}`).click()
    await expect(box(page).locator(`[data-testid="bill-card"][data-card="${cardId}"]`).getByTestId('bill-card-account')).toHaveText(`결제 통장: ${e.mark} 구독 통장`)
    const back = (await (await request.fetch('/api/state', { headers: { origin: test.info().project.use.baseURL! } })).json()).cards.find((c: { id: string }) => c.id === cardId)
    expect(back).toEqual(before)
  })
})

// W-18 (spec 019 S-25…S-28), the user's third screen check ("이 종류부터가 존나 이상하다니까", "카드 결제일은 14일인데 돈의
// 흐름이 어떻게 흐른다는거야", "너 또 14일에 맞춰서 만들기만 해봐"): the subscriptions target (나가는 만큼) of an account that
// also pays a card and sends a regular transfer (flow-tasks-data.ts `makeW18Data`), at 1519×798, once per billing day of
// the card — two days, so no day is the code's: the map must show the one the data has.
for (const day of [7, 25]) {
  test.describe.serial(`W-18 labels, one amount mode, the map's dates — card billing day ${day}`, () => {
    let e: W18Data
    const restOf = async (page: Page) => Number((await page.getByTestId('kpi-rest').locator('.num').first().innerText()).replace(/[^\d−-]/g, '').replace('−', '-'))
    const amountOf = async (page: Page, id: string) => Number((await card(page, id).locator('.namt').innerText()).replace(/[^\d]/g, ''))
    const wonOf = (text: string) => Number(text.replace(/[^\d]/g, ''))
    const editSubs = async (page: Page) => {
      await card(page, `t:${e.tg.subs}`).click()
      await box(page).getByRole('button', { name: /고치기$/ }).first().click()
      return sheet(page, '분배 대상 수정')
    }
    test.beforeAll(async ({ request }) => { e = await makeW18Data(request, test.info().project.use.baseURL!, `${MARK}-w18d${day}`, day) })
    test.afterAll(async ({ request }) => { await e?.drop(request) })
    test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: 1519, height: 798 }) })

    let outgo = 0
    let rest0 = 0
    test('(a) 나가는 만큼 = what leaves the account: its subscriptions, the card\'s bill, the transfer — each listed with its date, summed', async ({ page }) => {
      await openFlow(page)
      outgo = await amountOf(page, `t:${e.tg.subs}`)
      rest0 = await restOf(page)
      await card(page, `t:${e.tg.subs}`).click()
      const parts = box(page).getByTestId('outgo-part')
      const row = (name: string) => parts.filter({ hasText: name })
      await expect(row(e.names.video).locator('dd')).toHaveText(won(13_000))
      await expect(row(e.names.music)).toContainText(e.names.card) // a subscription on the card names the card
      await expect(row(e.names.music).locator('dd')).toHaveText(won(10_900))
      await expect(row(e.names.card).filter({ hasText: '카드 지출·채우기' }).locator('dd')).toHaveText(won(123_000))
      await expect(row(e.names.xfer).locator('dd')).toHaveText(won(100_000))
      await expect(row(e.names.xfer)).toContainText('27일') // the transfer's own day
      // the parts add up to the target's amount
      const sum = (await parts.locator('dd').allInnerTexts()).reduce((a, x) => a + wonOf(x), 0)
      expect(sum).toBe(outgo)
      // what leaves the account: the card's bill comes with this target (not apart), the transfer too
      const outs = box(page).getByTestId('out-row')
      await expect(outs.filter({ hasText: e.names.card }).locator('b.num')).not.toHaveClass(/apart/)
      await expect(outs.filter({ hasText: e.names.card }).locator('b.num')).toHaveText(won(123_000 + 10_900))
      // the card money is off the left over once: 이 달 지출 does not count it again (the target sends it)
      await expect(page.getByTestId('kpi-rest')).toContainText('이 달 지출 ₩0')
    })

    test('(b) switched to 고정: the amount is its phase amount; the card\'s money goes back to the pay account, off the left over', async ({ page, request }) => {
      await openFlow(page)
      const ed = await editSubs(page)
      await expect(ed.locator('#tg-kind')).toHaveText('구독')
      await expect(ed.getByTestId('target-mode').getByRole('button', { name: '나가는 만큼', exact: true })).toHaveAttribute('aria-pressed', 'true')
      await ed.getByTestId('target-mode').getByRole('button', { name: '고정', exact: true }).click()
      await noScroll(page, '분배 대상 (이름표와 금액 방식)')
      await ed.getByRole('button', { name: '저장', exact: true }).click()
      await expect(ed).toHaveCount(0)
      expect((await state(request)).targets.find((x) => x.id === e.tg.subs)).toMatchObject({ kind: 'subscriptions', amountMode: 'amount' })
      await expect(card(page, `t:${e.tg.subs}`).locator('.namt')).toHaveText(won(50_000))
      expect(await restOf(page)).toBe(rest0 + outgo - 123_000 - 50_000)
      await expect(card(page, `cd:${e.card}`)).toContainText(won(123_000)) // only the spending: nobody sends the subscription on the card now
      expect(await card(page, `cd:${e.card}`).count()).toBe(1)
    })

    test('(c) only the label changes (구독 → 기타): the amount stays; then back to 구독 · 나가는 만큼', async ({ page, request }) => {
      await openFlow(page)
      let ed = await editSubs(page)
      await choose(ed.locator('#tg-kind'), { label: '기타' })
      await ed.getByRole('button', { name: '저장', exact: true }).click()
      await expect(ed).toHaveCount(0)
      expect((await state(request)).targets.find((x) => x.id === e.tg.subs)).toMatchObject({ kind: 'fixed', amountMode: 'amount' })
      await expect(card(page, `t:${e.tg.subs}`).locator('.namt')).toHaveText(won(50_000))
      expect((await state(request)).phases.find((p) => p.id === e.phase)!.amounts[e.tg.subs]).toBe(50_000)
      ed = await editSubs(page)
      await choose(ed.locator('#tg-kind'), { label: '구독' })
      await ed.getByTestId('target-mode').getByRole('button', { name: '나가는 만큼', exact: true }).click()
      await ed.getByRole('button', { name: '저장', exact: true }).click()
      await expect(ed).toHaveCount(0)
      expect((await state(request)).targets.find((x) => x.id === e.tg.subs)).toMatchObject({ kind: 'subscriptions', amountMode: 'outgo' })
      await expect(card(page, `t:${e.tg.subs}`).locator('.namt')).toHaveText(won(outgo))
      expect(await restOf(page)).toBe(rest0)
    })

    test(`(d) the map's card is the card, named by it, on its own billing day ${day} — the next month's, after the transfer`, async ({ page }) => {
      await openFlow(page)
      const c = card(page, `cd:${e.card}`)
      await expect(c.locator('.nname')).toHaveText(e.names.card)
      // the bill this month's money pays: the card's billing day of the next month (the data: the spending's round)
      expect(e.nextYm > e.ym).toBe(true)
      await expect(c.locator('.nbadge')).toHaveText(`다음 달 ${day}일`)
      await expect(c.locator('.namt')).toHaveText(won(123_000 + 10_900))
      // after the target it leaves with, in date order: the subscriptions of the 3rd, the transfer of the 27th, the card
      const order = await page.locator('.dcanvas .node').evaluateAll((els) => els.map((x) => ({ id: (x as HTMLElement).dataset.node!, top: x.getBoundingClientRect().top, left: x.getBoundingClientRect().left })))
      const col2 = order.filter((x) => x.id.startsWith('sb:') || x.id.startsWith('tr:') || x.id.startsWith('cd:')).sort((a, b) => a.top - b.top).map((x) => x.id)
      expect(col2.indexOf(`sb:${e.acc.subs}`)).toBeLessThan(col2.indexOf(`tr:${e.xfer}`))
      expect(col2.indexOf(`tr:${e.xfer}`)).toBeLessThan(col2.indexOf(`cd:${e.card}`))
      await expect(card(page, `tr:${e.xfer}`).locator('.nbadge')).toHaveText('27일')
      await c.click()
      await expect(box(page).getByTestId('bill-date')).toHaveText(`결제일 다음 달 ${day}일`)
      await expect(box(page).getByTestId('bill-carrier')).toContainText('Seed Subscriptions')
      const items = box(page).getByTestId('bill-item')
      await expect(items.filter({ hasText: e.names.lamp })).toContainText(won(123_000))
      await expect(items.filter({ hasText: e.names.music })).toContainText(won(10_900))
    })

    test('(e) no 0-won part or chip on 돈의 흐름', async ({ page }) => {
      await openFlow(page)
      await expect(page.locator('[data-along]')).toHaveCount(0)
      for (const t of await page.locator('.dcanvas .node .namt').allInnerTexts()) expect(t, 'a card of ₩0 on the map').not.toBe(won(0))
      await card(page, `t:${e.tg.subs}`).click()
      for (const t of await box(page).getByTestId('outgo-part').locator('dd').allInnerTexts()) expect(t, 'a 0-won part').not.toBe(won(0))
      for (const t of await box(page).getByTestId('out-row').locator('b.num').allInnerTexts()) expect(t, 'a 0-won outgoing row').not.toBe(won(0))
      const ed = await editSubs(page)
      await expect(ed).not.toContainText('함께 보낼 것')
      await page.keyboard.press('Escape')
    })

    test('(f) targets saved with an old kind read back the same: 기타 · 고정 and 생활 · 나가는 만큼, saved unchanged', async ({ page, request }) => {
      const base = test.info().project.use.baseURL!
      // the shape before W-18: a fixed target with no amountMode (an old client)
      const r = await request.fetch('/api/targets', { method: 'POST', data: { name: `${e.mark} 예전 고정`, kind: 'fixed', accountId: e.acc.trip, note: 'old-memo' }, headers: { origin: base } })
      expect(r.status()).toBe(201)
      const old = await r.json()
      try {
        const before = (await state(request)).targets.find((x) => x.id === old.id)!
        expect(before).toMatchObject({ kind: 'fixed', amountMode: 'amount' })
        const live = (await state(request)).targets.find((x) => x.id === e.tg.live)!
        await openFlow(page)
        // the old fixed target has no amount this month: no card on the map; it opens from '이번 달에 없음' (S-17)
        for (const [name, label, mode] of [[`${e.mark} 예전 고정`, '기타', '고정'], [live.name, '생활', '나가는 만큼']] as const) {
          await editTarget(page, name)
          const ed = sheet(page, '분배 대상 수정')
          await expect(ed.locator('#tg-kind')).toHaveText(label)
          await expect(ed.getByTestId('target-mode').getByRole('button', { name: mode, exact: true })).toHaveAttribute('aria-pressed', 'true')
          await ed.getByRole('button', { name: '저장', exact: true }).click()
          await expect(ed).toHaveCount(0)
        }
        const after = await state(request)
        expect(after.targets.find((x) => x.id === old.id)).toEqual(before)
        expect(after.targets.find((x) => x.id === e.tg.live)).toEqual(live)
      } finally {
        await request.fetch(`/api/targets/${old.id}`, { method: 'DELETE', headers: { origin: base } })
      }
    })
  })
}

// rc2-10 (after W-18; the PM's look at W-18's screens and the leftover list): the same made-up data as W-18
// (`makeW18Data`), once per billing day of the card (7 and 25), so a date the screen shows can only be the data's.
for (const day of [7, 25]) {
  test.describe.serial(`rc2-10 after W-18 — card billing day ${day}`, () => {
    let e: W18Data
    const base = () => test.info().project.use.baseURL!
    const wd = (date: string) => new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))).toLocaleString('ko-KR', { weekday: 'short' })
    const md = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}(${wd(date)})`
    test.beforeAll(async ({ request }) => { e = await makeW18Data(request, base(), `${MARK}-r10d${day}`, day) })
    test.afterAll(async ({ request }) => { await e?.drop(request) })
    test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: 1519, height: 798 }) })

    test(`(1) 현황's head names the card's own bill date (day ${day}), not the settings' billing day`, async ({ page, request }) => {
      const cards = ((await (await request.fetch('/api/state', { headers: { origin: base() } })).json()) as { cards: { id: string }[] }).cards
      // the bill this month's money pays: the card's day of the next month (the map's '다음 달 n일', W-18 (d))
      const last = new Date(Number(e.nextYm.slice(0, 4)), Number(e.nextYm.slice(5, 7)), 0).getDate()
      const date = `${e.nextYm}-${String(Math.min(day, last)).padStart(2, '0')}`
      await page.goto('/')
      const bill = page.getByTestId('home-card-bill')
      await expect(bill).toBeVisible()
      // every card with its own date in the tooltip; the nearest in the head
      await bill.focus()
      await expect(page.getByRole('tooltip')).toContainText(`${e.names.card} ${md(date)}`)
      if (cards.length === 1) {
        await expect(bill).toHaveAttribute('data-date', date)
        await expect(bill).toHaveText(md(date))
      }
    })

    test('(2) the map\'s 구독료 card shows every charge\'s own day (3·5일), the tooltip lists each', async ({ page, request }) => {
      // a second subscription paid straight from the subscriptions account, on the 5th (the data's video is on the 3rd)
      const r = await request.fetch('/api/subscriptions', { method: 'POST', headers: { origin: base() }, data: {
        name: `${e.mark} 뉴스`, plan: '기본', amount: 7_000, currency: 'KRW', vat: 0, cycle: 'monthly', status: 'active', category: 'content',
        nextDate: `${e.ym}-05`, path: 'direct', verified: false, accountId: e.acc.subs,
      } })
      expect(r.status()).toBe(201)
      const news = (await r.json()).id as string
      try {
        await openFlow(page)
        const b = card(page, `sb:${e.acc.subs}`).getByTestId('node-badge')
        await expect(b).toHaveText('3·5일')
        await b.hover()
        await expect(page.getByRole('tooltip')).toContainText(`${e.names.video} 3일`)
        await expect(page.getByRole('tooltip')).toContainText(`${e.mark} 뉴스 5일`)
        // the box of the subscriptions account says the same days
        await card(page, `t:${e.tg.subs}`).click()
        await expect(box(page).getByTestId('out-row').filter({ hasText: '구독료' })).toContainText('3·5일')
      } finally {
        await request.fetch(`/api/subscriptions/${news}`, { method: 'DELETE', headers: { origin: base() } })
      }
    })

    test('(3) the bar groups and names by label: the 구독 target is 구독 on 돈의 흐름 and 현황, never 지출', async ({ page }) => {
      await openFlow(page)
      const legend = page.getByTestId('flow-bar').locator('.klegend > span')
      await expect(legend.filter({ hasText: '구독' })).toHaveCount(1)
      await expect(legend.filter({ hasText: '기타' })).toHaveCount(1) // the trip target (기타 · 고정 200,000)
      // the card money the subscriptions target sends is in its part: no 지출 part this month (이 달 지출 ₩0)
      await expect(page.getByTestId('kpi-rest')).toContainText('이 달 지출 ₩0')
      await expect(legend.filter({ hasText: /^지출/ })).toHaveCount(0)
      await page.goto('/')
      const hl = page.locator('.hcard .klegend > span')
      await expect(hl.filter({ hasText: '구독' })).toHaveCount(1)
      // the row of the subscriptions target names its label
      const row = page.locator('.srow').filter({ hasText: 'Seed Subscriptions' })
      await expect(row.locator('.sbar small')).toContainText('구독')
      await expect(row.locator('.sbar small')).not.toContainText('지출')
    })

    test('(4) one target, one icon: the subscriptions and trip targets look the same on the map and on 현황', async ({ page }) => {
      await openFlow(page)
      const onMap = { subs: await card(page, `t:${e.tg.subs}`).locator('.ntile').getAttribute('data-icon'), trip: await card(page, `t:${e.tg.trip}`).locator('.ntile').getAttribute('data-icon') }
      expect(onMap.subs).toBe('repeat') // no icon of its own or of its account: the 구독 label's
      await page.goto('/')
      await expect(page.locator('.srow').filter({ hasText: 'Seed Subscriptions' }).locator('.tile')).toHaveAttribute('data-icon', onMap.subs!)
      await expect(page.locator('.srow').filter({ hasText: `${e.mark} 여행` }).locator('.tile')).toHaveAttribute('data-icon', onMap.trip!)
    })

    test('(11) a change from a past month says so in the dialog before saving (a warning only: nothing is refused)', async ({ page }) => {
      const prev = (() => { const [y, m] = e.ym.split('-').map(Number); const d = new Date(y!, m! - 2, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` })()
      const WARN = '지난 달부터 바뀌어요 — 지난 달의 숫자가 바뀝니다'
      const field = (ed: ReturnType<typeof sheet>, id: string) => ed.locator('.field').filter({ has: page.locator(`label[for="${id}"]`) }).locator('.mpbox')
      await openFlow(page)
      // the regular transfer: this month's start says nothing; a start last month does — the buttons stay where they were
      await card(page, `tr:${e.xfer}`).click()
      await box(page).getByRole('button', { name: /고치기$/ }).first().click()
      let ed = sheet(page, '정기 이체 수정')
      await expect(ed.getByTestId('past-warn')).toHaveCount(0)
      await page.locator('.modal').last().evaluate((m) => Promise.all(m.getAnimations({ subtree: true }).map((a) => a.finished))) // the dialog has opened
      const save0 = await ed.getByRole('button', { name: '저장', exact: true }).boundingBox()
      await fillMonth(field(ed, 'tr-fromym'), prev)
      await expect(ed.getByTestId('past-warn')).toHaveText(WARN)
      expect(await ed.getByRole('button', { name: '저장', exact: true }).boundingBox()).toEqual(save0)
      await expect(ed.getByRole('button', { name: '저장', exact: true })).toBeEnabled()
      await ed.getByRole('button', { name: '취소', exact: true }).click()
      // the target: a start month last month
      await card(page, `t:${e.tg.trip}`).click()
      await box(page).getByRole('button', { name: /고치기$/ }).first().click()
      ed = sheet(page, '분배 대상 수정')
      await expect(ed.getByTestId('past-warn')).toHaveCount(0)
      await fillMonth(field(ed, 'tg-from'), prev)
      await expect(ed.getByTestId('past-warn')).toHaveText(WARN)
      await ed.getByRole('button', { name: '취소', exact: true }).click()
      // 새로 보내기 from the pay account while last month is looked at: it starts in that month
      await page.goto(`/flow?ym=${prev}`)
      await page.locator('[data-node="pay"]').first().waitFor()
      await page.getByTestId('add-send').click()
      ed = sheet(page, '새로 보내기')
      await expect(ed.getByTestId('past-warn')).toHaveText(WARN)
      await ed.getByRole('button', { name: '취소', exact: true }).click()
      await openFlow(page)
      await page.getByTestId('add-send').click()
      await expect(sheet(page, '새로 보내기').getByTestId('past-warn')).toHaveCount(0)
      await sheet(page, '새로 보내기').getByRole('button', { name: '취소', exact: true }).click()
    })

    // last of the group: it changes the subscriptions target (drop puts the seed's target and phase back at the end)
    test('(5) 보내는 통장 바꾸기 on a 구독-labelled 고정 target: its money comes from another account as a regular transfer', async ({ page, request }) => {
      const st0 = await state(request)
      const tg = st0.targets.find((x) => x.id === e.tg.subs)!
      const { id: _id, ...body } = tg
      expect((await request.fetch(`/api/targets/${e.tg.subs}`, { method: 'PUT', headers: { origin: base() }, data: { ...body, amountMode: 'amount' } })).status()).toBe(200)
      const made: string[] = []
      try {
        await openFlow(page)
        await card(page, `t:${e.tg.subs}`).click()
        await box(page).getByTestId('change-from').click()
        const ed = sheet(page, `${tg.name} · 보내는 통장 바꾸기`)
        await choose(ed.locator('#ch-from'), e.acc.live)
        await expect(ed.getByTestId('change-plan')).toContainText(won(50_000))
        await ed.getByRole('button', { name: '바꾸기', exact: true }).click()
        await expect(ed).toHaveCount(0)
        const after = await state(request)
        const xs = after.transfers.filter((x) => x.fromAccountId === e.acc.live && x.toAccountId === e.acc.subs)
        made.push(...xs.map((x) => x.id))
        expect(xs.length).toBeGreaterThan(0)
        expect(xs[0]).toMatchObject({ amount: 50_000, fromYm: e.ym })
        expect(after.targets.find((x) => x.id === e.tg.subs)).toMatchObject({ kind: 'subscriptions', amountMode: 'amount', stopYm: e.ym })
        await openFlow(page)
        await expect(card(page, `tr:${xs[0]!.id}`)).toContainText(won(50_000))
      } finally {
        for (const id of made) await request.fetch(`/api/transfers/${id}`, { method: 'DELETE', headers: { origin: base() } })
      }
    })
  })
}

// rc2-11 (the last three things rc2-10 saw): the same made-up data as W-18 (`makeW18Data`), once per billing day of the
// card (7 and 25). The subscriptions target (나가는 만큼) carries its account, which pays the card and sends a transfer.
for (const day of [7, 25]) {
  test.describe.serial(`rc2-11 — card billing day ${day}`, () => {
    let e: W18Data
    const base = () => test.info().project.use.baseURL!
    const putSubs = async (request: APIRequestContext, over: Record<string, unknown>) => {
      const { id: _id, ...body } = (await state(request)).targets.find((x) => x.id === e.tg.subs)!
      expect((await request.fetch(`/api/targets/${e.tg.subs}`, { method: 'PUT', headers: { origin: base() }, data: { ...body, ...over } })).status()).toBe(200)
    }
    test.beforeAll(async ({ request }) => { e = await makeW18Data(request, base(), `${MARK}-r11d${day}`, day) })
    test.afterAll(async ({ request }) => { await e?.drop(request) })
    test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: 1519, height: 798 }) })

    test('(2) the card box says who pays the card money: the 나가는 만큼 target that sends it, else the left over', async ({ page, request }) => {
      const subsName = (await state(request)).targets.find((x) => x.id === e.tg.subs)!.name
      await openFlow(page)
      await card(page, `cd:${e.card}`).click()
      await expect(box(page).getByTestId('bill-carrier')).toContainText(subsName)
      await expect(box(page).getByTestId('payout-hint')).toHaveText(`${e.names.subs}의 카드로 낸 이 달의 카드 지출과 버퍼 채우기예요. ${subsName}이(가) 보내요.`)
      // 고정: nobody sends the card's money; it is off the left over (the seed's target is put back by drop)
      await putSubs(request, { amountMode: 'amount' })
      await openFlow(page)
      await card(page, `cd:${e.card}`).click()
      await expect(box(page).getByTestId('bill-apart')).toBeVisible()
      await expect(box(page).getByTestId('payout-hint')).toHaveText(`${e.names.subs}의 카드로 낸 이 달의 카드 지출과 버퍼 채우기예요. 위 여유에서 이미 뺀 금액이에요.`)
      await putSubs(request, { amountMode: 'outgo' })
    })

    test('(3) a stopped ₩0 target is not the source of its account\'s transfer: the ribbon starts at the account itself', async ({ page, request }) => {
      // the subscriptions target as 보내는 통장 바꾸기 leaves it: 고정 and stopped this month (drop puts the seed's back)
      await putSubs(request, { amountMode: 'amount', stopYm: e.ym })
      try {
        await openFlow(page)
        const own = card(page, `ac:${e.acc.subs}`)
        await expect(own.locator('.nname')).toHaveText(e.names.subs)
        await expect(own.locator('.namt')).toHaveText(won(100_000))
        await expect(own.getByTestId('node-badge')).toHaveText('잔액에서')
        await expect(card(page, `t:${e.tg.subs}`)).toHaveCount(0) // under '이번 달에 없음', not drawn with a ribbon
        await own.click()
        await expect(box(page).getByTestId('own-hint')).toBeVisible()
        await expect(box(page).getByTestId('out-row').filter({ hasText: e.names.save })).toContainText(won(100_000))
        // the phone list: the transfer follows the account it leaves
        await page.setViewportSize({ width: 390, height: 844 })
        await openFlow(page)
        const ids = await page.locator('.plist [data-node]').evaluateAll((els) => els.map((x) => (x as HTMLElement).dataset.node!))
        expect(ids.indexOf(`tr:${e.xfer}`)).toBe(ids.indexOf(`ac:${e.acc.subs}`) + 1)
        expect(ids).not.toContain(`t:${e.tg.subs}`)
      } finally {
        await putSubs(request, { amountMode: 'outgo', stopYm: null })
      }
    })
  })
}
