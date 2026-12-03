// The places of 자금 흐름 (/flow, spec 021; spec 022 R-4 layout) for the E2E that edit targets, phases, the split and the
// setup tabs. The map's cards carry `data-node` (`ac:<account id>`, `in:…`, `oc:…`); the box on the right (`box`) shows
// the month (to do, schedule, phases, 이번 달에 없음) or the picked card; every change opens a large dialog from a visible
// button. Desktop width only (the phone list has its own checks in flow.spec.ts).
// Was spec 019's 돈의 흐름 map (W-9): a target's card, the pay card (`data-node="pay"`) and its 보내는 돈 rows.
import { expect, type Page } from '@playwright/test'

export type FlowTab = '통장·카드' | '생활비 구성' | '분배 설정' | 'Accounts · cards' | 'Living costs' | 'Split settings'
/** Open 자금 흐름 (a page load) and, when named, a tab under the map. */
export async function flow(page: Page, tab?: FlowTab) {
  await page.goto('/flow')
  await page.getByTestId('flow-box').waitFor()
  if (tab) await page.getByRole('tab', { name: tab }).click()
}
/** Reload and come back to 자금 흐름: proves the value came from the server. */
export async function reflow(page: Page, tab?: FlowTab) {
  await page.reload()
  await flow(page, tab)
}
export const box = (page: Page) => page.getByTestId('flow-box')
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** The map's card by its key (`ac:<id>`, `in:…`, `oc:…`) or, given a name, the first card that shows it. */
export const node = (page: Page, name: string | RegExp) =>
  typeof name === 'string' && /^(ac|in|oc|bill|t|ph):/.test(name)
    ? page.locator(`[data-testid=flow-map] [data-node="${name}"]`).first()
    : page.locator('[data-testid=flow-map] [data-node]').filter({ hasText: name }).first()
/** Back to the month in the box (to do, schedule, phases, 이번 달에 없음). */
export async function closeBox(page: Page) {
  const back = box(page).getByTestId('box-month')
  if (await back.count()) await back.click()
  await expect(box(page).getByTestId('add-phase')).toBeVisible()
}
export async function openNode(page: Page, name: string | RegExp) {
  await node(page, name).click()
  await expect(box(page)).toContainText(name)
}
const payId = async (page: Page) => ((await (await page.request.get('/api/state')).json()) as { settings: { payAccountId: string | null } }).settings.payAccountId
/** The pay account's card: its box holds the left over (여유), 실수령 바꿔 보기, 계산 보기 and 여유 나누기. */
export async function payBox(page: Page) {
  await node(page, `ac:${(await payId(page)) ?? ''}`).click()
  await expect(box(page).getByTestId('left-here')).toBeVisible()
  return box(page)
}
/** 여유 나누기 (the split items' dialog): from the pay account's box. */
export async function openSplit(page: Page) {
  await payBox(page)
  await box(page).getByRole('button', { name: /^(여유 나누기|Split the left over)$/ }).first().click()
}
/** The head's month field. */
export const flowMonth = (page: Page) => page.getByRole('group', { name: /^(달 고르기|Pick a month)$/ })

/**
 * Open a target's big dialog (분배 대상 수정): its pencil (`<name> 고치기`) under 이번 달에 없음 in the month's box, else in
 * the box of the account card it sends to (받는 돈).
 */
export async function editTarget(page: Page, name: string) {
  const pencil = new RegExp(`^(${esc(name)} 고치기|Edit ${esc(name)})$`)
  await closeBox(page)
  const absent = box(page).locator('[data-testid="absent-row"]').filter({ has: page.getByRole('button', { name: pencil }) })
  if (await absent.count()) { await absent.first().getByRole('button', { name: pencil }).click(); return }
  const cards = page.locator('[data-testid=flow-map] [data-node^="ac:"]')
  for (let i = 0; i < (await cards.count()); i++) {
    await cards.nth(i).click()
    const b = box(page).getByTestId('acc-in').getByRole('button', { name: pencil })
    if (await b.count()) { await b.first().click(); return }
  }
  throw new Error(`${name}: no pencil under 이번 달에 없음 nor in an account card's 받는 돈`)
}
export const phaseRows = (page: Page) => box(page).getByTestId('phase-row')
export const phaseRow = (page: Page, name: string | RegExp) => phaseRows(page).filter({ hasText: name }).first()
/** The phase's big dialog (구간 수정): the pencil of its row in the month's box. */
export async function editPhase(page: Page, name?: string) {
  await closeBox(page)
  const row = name ? page.locator(`[data-testid="phase-row"][data-phase="${name}"]`) : phaseRows(page).last()
  const n = name ?? (await row.getAttribute('data-phase'))!
  await row.getByRole('button', { name: new RegExp(`^(${esc(n)} 구간 수정|Edit phase ${esc(n)})`) }).click()
}
/**
 * A target's amount this month as 자금 흐름 shows it: its line in the 받는 돈 of the account card it sends to; null when no
 * account card shows it (nothing this month).
 */
export async function targetAmount(page: Page, name: string): Promise<number | null> {
  const num = (s: string) => Number(s.replace(/[^\d−-]/g, '').replace('−', '-'))
  const pencil = new RegExp(`^(${esc(name)} 고치기|Edit ${esc(name)})$`)
  const cards = page.locator('[data-testid=flow-map] [data-node^="ac:"]')
  // a target that sends to several accounts (저축 · 투자 by item) has a line in each: the sum is the target's amount, as the
  // month table's one row was
  let v: number | null = null
  for (let i = 0; i < (await cards.count()); i++) {
    await cards.nth(i).click()
    // its line has its pencil; the remainder target's line (여유 전부) has none, so its name is matched too
    const own = box(page).getByTestId('in-line').filter({ has: page.getByRole('button', { name: pencil }) })
    const named = box(page).getByTestId('in-line').filter({ has: page.locator('.nm > span:first-child', { hasText: new RegExp(`^${esc(name)}$`) }) })
    const line = (await own.count()) ? own : named
    if (await line.count()) v = (v ?? 0) + num(await line.first().locator('.am b.num').first().innerText())
  }
  await closeBox(page)
  return v
}
/**
 * Open the box that shows a target (spec 022: a target has no box of its own): the box of the account card it sends to,
 * where its 받는 돈 line and its actions (조정, 계산 보기, 바꾸기) are; or the month's box when it is under 이번 달에 없음.
 */
export async function openTarget(page: Page, name: string) {
  const pencil = new RegExp(`^(${esc(name)} 고치기|Edit ${esc(name)})$`)
  const cards = page.locator('[data-testid=flow-map] [data-node^="ac:"]')
  for (let i = 0; i < (await cards.count()); i++) {
    await cards.nth(i).click()
    if (await box(page).getByTestId('acc-in').getByRole('button', { name: pencil }).count()) return box(page)
  }
  await closeBox(page)
  await expect(box(page).locator('[data-testid="absent-row"]').filter({ hasText: name })).toBeVisible()
  return box(page)
}
