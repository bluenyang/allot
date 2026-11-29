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
import { MARK as RUN, choose, sheet } from './helpers'
import { box } from './flow-helpers'
import { makeTaskData, type TaskData } from './flow-tasks-data'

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
