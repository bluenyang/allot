// spec 019 W-9: the places of 돈의 흐름 (/flow) for the E2E that used 월급 분배's tabs. A card of the map is found by its
// name (`node`); the info box (`box`) shows the chosen card, phase or the month; `editTarget`, `editPhase`,
// `openSplit` open the big dialogs the old tables opened. Desktop width only (the phone list has its own checks).
import { expect, type Page } from '@playwright/test'

export type FlowTab = '통장·카드' | '생활비 구성' | '분배 설정' | 'Accounts · cards' | 'Living costs' | 'Split settings'
/** Open 돈의 흐름 (a page load) and, when named, a tab under the map. */
export async function flow(page: Page, tab?: FlowTab) {
  await page.goto('/flow')
  await page.locator('[data-node="pay"]').first().waitFor()
  if (tab) await page.getByRole('tab', { name: tab }).click()
}
/** Reload and come back to 돈의 흐름: proves the value came from the server. */
export async function reflow(page: Page, tab?: FlowTab) {
  await page.reload()
  await flow(page, tab)
}
export const box = (page: Page) => page.getByTestId('flow-box')
/** The map's card of a target (by its name), or of anything else by its words. */
export const node = (page: Page, name: string | RegExp) => page.locator('.dcanvas [data-node], .plist [data-node]').filter({ hasText: name }).first()
export const nodeOfKind = (page: Page, kind: string) => page.locator(`.dcanvas [data-kind="${kind}"], .plist [data-kind="${kind}"]`).first()
/** Close the box's card or phase: it shows the month again (to do, schedule, phases). */
export async function closeBox(page: Page) {
  const x = box(page).getByRole('button', { name: /^(닫기|Close)$/ })
  if (await x.count()) await x.first().click()
  await expect(box(page).getByTestId('add-phase')).toBeVisible()
}
export async function openNode(page: Page, name: string | RegExp) {
  await node(page, name).click()
  await expect(box(page)).toContainText(name)
}
/** The target's big dialog (분배 대상 수정), from its box (`openTarget`): the box's pencil. */
export async function editTarget(page: Page, name: string) {
  // W-20 (spec 019 S-34): a target is no card of its own — it is in its account's card; its box opens from the pay card's
  // list of what is sent (or, with nothing this month, from 이번 달에 없음)
  await openTarget(page, name)
  await box(page).getByRole('button', { name: new RegExp(`^(${name} 고치기|Edit ${name})$`) }).click()
}
export const phaseRows = (page: Page) => box(page).getByTestId('phase-row')
export const phaseRow = (page: Page, name: string | RegExp) => phaseRows(page).filter({ hasText: name }).first()
/** The phase's big dialog (구간 수정), from the box's phase list: the phase, then its pencil. */
export async function editPhase(page: Page, name?: string) {
  await closeBox(page)
  const row = name ? phaseRow(page, name) : phaseRows(page).last()
  const n = name ?? (await row.getAttribute('data-phase'))!
  await row.click()
  await box(page).getByRole('button', { name: new RegExp(`^(${n} 구간 수정|Edit phase ${n})`) }).click()
}
/** 여유 나누기 (the split items' dialog): from the pay card (W-20: the left over is the pay card's; was the remainder target's card). */
export async function openSplit(page: Page) {
  await page.locator('[data-node="pay"]').first().click()
  await box(page).getByRole('button', { name: /^(여유 나누기|Split the left over)$/ }).click()
}
/** The pay card's box: the month's simulation (in, sent, spending, left over, 실수령 수정, 계산 보기). */
export async function payBox(page: Page) {
  await page.locator('[data-node="pay"]').first().click()
  await expect(box(page).getByTestId('rest-line')).toBeVisible()
  return box(page)
}
/** The head's month field. */
export const flowMonth = (page: Page) => page.getByRole('group', { name: /^(달 고르기|Pick a month)$/ })

const exactRe = (s: string) => new RegExp(`^${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`)
/** A target's own card on the map (desktop), by its exact name: since W-20 only a target with no account has one (dashed, S-34). */
export const targetCard = (page: Page, name: string) => page.locator('.dcanvas [data-node^="t:"]').filter({ has: page.locator('.nname', { hasText: exactRe(name) }) })
/** A target's row in the pay card's box (보내는 돈): every target with money this month (W-20: they are in their account's card). */
async function sentRow(page: Page, name: string) {
  await page.locator('[data-node="pay"]').first().click()
  await expect(box(page).getByTestId('rest-line')).toBeVisible()
  return box(page).locator(`[data-testid="sent-row"][data-name="${name}"]`)
}
/** A target's row in the box of its account's card (the remainder target is not in the pay card's list): the first card that holds it. */
async function allotRow(page: Page, name: string) {
  const cards = page.locator('.dcanvas [data-node^="ac:"], .plist [data-node^="ac:"]')
  for (let i = 0; i < (await cards.count()); i++) {
    await cards.nth(i).click()
    const r = box(page).locator(`[data-testid="allot-target"][data-name="${name}"]`)
    if (await r.count()) return r.first()
  }
  return null
}
/**
 * Open a target's box: its own card (no account); else its row in the pay card's box (or its account card's box); else, for a target with nothing
 * this month (S-17), its row under 이번 달에 없음.
 */
export async function openTarget(page: Page, name: string) {
  const card = targetCard(page, name)
  if (await card.count()) await card.first().click()
  else {
    const row = await sentRow(page, name)
    if (await row.count()) await row.first().click()
    else {
      // nothing this month: under 이번 달에 없음; else (the remainder target) in its account card's box
      await closeBox(page)
      const fold = box(page).getByTestId('absent')
      const absent = fold.locator(`[data-testid="absent-row"][data-name="${name}"]`)
      if (await fold.count()) {
        const toggle = fold.getByTestId('absent-toggle')
        if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click()
      }
      if (await absent.count()) await absent.locator('.aname').click()
      else {
        const inCard = await allotRow(page, name)
        if (!inCard) throw new Error(`${name}: no card, no row in the pay card's box, not under 이번 달에 없음`)
        await inCard.click()
      }
    }
  }
  await expect(box(page).getByRole('heading', { name, exact: true })).toBeVisible()
  return box(page)
}
/** A target's amount this month as 돈의 흐름 shows it: its own card, or its row in the pay card's box; null when neither (nothing this month). */
export async function targetAmount(page: Page, name: string): Promise<number | null> {
  const card = targetCard(page, name)
  const num = (s: string) => Number(s.replace(/[^\d−-]/g, '').replace('−', '-'))
  if (await card.count()) return num(await card.first().locator('.namt').innerText())
  const row = await sentRow(page, name)
  let v = (await row.count()) ? num(await row.locator('b.num').first().innerText()) : null
  if (v === null) { const r = await allotRow(page, name); if (r) v = num(await r.locator('b.num').first().innerText()) } // the remainder target
  await closeBox(page)
  return v
}
