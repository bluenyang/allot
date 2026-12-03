import { expect, type Locator, type Page } from '@playwright/test'

export const MARK = `E2E-${Date.now().toString(36)}`

/** Open a page by its name and wait for the data to be on screen. */
const PATH = { home: '/', subs: '/spend/subs', events: '/events', dev: '/dev' } as const // 월급 분배's '/pay' is 돈의 흐름: tests/e2e/flow-helpers.ts
export async function go(page: Page, hash: keyof typeof PATH, tab?: string) {
  await page.goto(PATH[hash])
  await page.getByRole('tablist').first().waitFor()
  if (tab) await page.getByRole('tab', { name: tab }).click()
}

/** Reload and come back to the same page/tab: proves the value came from the server. */
export async function reload(page: Page, hash: Parameters<typeof go>[1], tab?: string) {
  await page.reload()
  await go(page, hash, tab)
}

/**
 * Go to a menu entry inside the open app, with no page load: the sidebar's link, as a user does. A
 * `page.goto` to a history address loads the page again (a hash address did not), so a test whose point
 * is what an already open page does next uses this instead (spec 012 W-7).
 */
export async function menu(page: Page, name: string) {
  // the name starts the link's name: 대기 중인 변경 carries its count ("대기 중 1건")
  await page.locator('aside.side').getByRole('link', { name: new RegExp(`^${name}`) }).first().click()
}

/** An editor: since spec 022 every editor is a Dialog (role=dialog, named by its title); before, a role=form sheet. */
export const sheet = (page: Page, title: string | RegExp) => page.getByRole('dialog', { name: title })

/** Save the open sheet and wait until it has closed (the API answered). */
export async function saveSheet(page: Page, title: string | RegExp, button = '저장') {
  const s = sheet(page, title)
  await s.getByRole('button', { name: button, exact: true }).click()
  await expect(s).toBeHidden()
}

/** Delete in the open sheet: the delete button asks in a confirmation dialog (spec 010 S-14); confirm it. */
export async function deleteInSheet(page: Page, title: string | RegExp) {
  const s = sheet(page, title)
  await s.getByRole('button', { name: '삭제' }).click()
  const ask = page.getByRole('alertdialog')
  // Never trust "the sheet is hidden" alone: while a confirmation (a modal) is open the sheet is out of the accessibility
  // tree, so a role query reports it hidden before anything was deleted. SpendEditor keeps its own confirmation open
  // until the DELETE is answered; EditSheet's closes before it emits the delete. For every caller the DELETE response is
  // what says the item is gone, so wait for it, then for the question and the sheet to go.
  const deleted = page.waitForResponse((r) => r.request().method() === 'DELETE' && new URL(r.url()).pathname.startsWith('/api/'))
  await ask.getByRole('button', { name: '삭제', exact: true }).click()
  expect((await deleted).ok()).toBe(true)
  await expect(ask).toBeHidden()
  await expect(s).toBeHidden()
}

export async function noSaveError(page: Page) {
  await expect(page.locator('.save-err')).toHaveCount(0)
}

/** Pick an option of a Select (spec 010 S-13) by label, or by stored value as a string. */
export async function choose(trigger: Locator, pick: string | { label: string }) {
  const page = trigger.page()
  await trigger.click()
  const list = page.getByRole('listbox')
  const o = typeof pick === 'string' ? list.locator(`[role="option"][data-value="${pick}"]`) : list.getByRole('option', { name: pick.label, exact: true })
  await o.click()
  await expect(list).toBeHidden()
}

/** The labels of a Select's options (opens the list and closes it again). */
export async function optionTexts(trigger: Locator) {
  const page = trigger.page()
  await trigger.click()
  const list = page.getByRole('listbox')
  await expect(list).toBeVisible()
  const texts = (await list.getByRole('option').allTextContents()).map((x) => x.trim())
  await page.keyboard.press('Escape')
  await expect(list).toBeHidden()
  return texts
}

/** Months from `a` to `b` (`YYYY-MM`). */
const monthsBetween = (a: string, b: string) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7))

/**
 * Pick a day in a DateField (spec 019 S-4): open its card, step to the month (by years, then months) and press the day.
 * `field` is the field's group (`page.getByRole('group', { name: '다음 결제일' })`). Replaces rc.1's typing into the
 * date parts (DateInput): the day is picked, the stored string is the same `YYYY-MM-DD`.
 */
export async function fillDate(field: Locator, ymd: string) {
  const page = field.page()
  await field.locator('.dptrig').click()
  const card = page.locator('.dppop')
  await expect(card).toBeVisible()
  let diff = monthsBetween((await card.locator('[data-ym]').getAttribute('data-ym'))!, ymd.slice(0, 7))
  const steps: [number, string][] = [[12, '다음 해'], [-12, '이전 해'], [1, '다음 달'], [-1, '이전 달']]
  const en: Record<string, string> = { '다음 해': 'Next year', '이전 해': 'Previous year', '다음 달': 'Next month', '이전 달': 'Previous month' }
  const ko = (await page.locator('html').getAttribute('lang')) !== 'en'
  for (const [n, name] of steps) {
    while (n > 0 ? diff >= n : diff <= n) {
      await card.getByRole('button', { name: ko ? name : en[name], exact: true }).click()
      diff -= n
    }
  }
  await card.locator(`[data-ymd="${ymd}"]`).click()
  await expect(card).toBeHidden()
}

/** The `YYYY-MM-DD` a DateField holds ('' for none). */
export async function readDate(field: Locator) {
  await field.locator('.dptrig').waitFor()
  return (await field.locator('.dptrig').getAttribute('data-value')) ?? ''
}

/**
 * Pick a month in a MonthField (spec 019 S-4): open its card, step to the year and press the month.
 * `field` is the field's group (`s.getByRole('group', { name: '시작 월', exact: true })`). Replaces rc.1's typing
 * into MonthInput; the stored string is the same `YYYY-MM`.
 */
export async function fillMonth(field: Locator, ym: string) {
  const page = field.page()
  await field.locator('.mptrig').click()
  const card = page.locator('.mppop')
  await expect(card).toBeVisible()
  const year = async () => Number((await card.locator('[data-ym]').first().getAttribute('data-ym'))!.slice(0, 4))
  const ko = (await page.locator('html').getAttribute('lang')) !== 'en'
  let d = Number(ym.slice(0, 4)) - (await year())
  for (; d > 0; d--) await card.getByRole('button', { name: ko ? '다음 해' : 'Next year', exact: true }).click()
  for (; d < 0; d++) await card.getByRole('button', { name: ko ? '이전 해' : 'Previous year', exact: true }).click()
  await card.locator(`[data-ym="${ym}"]`).click()
  await expect(card).toBeHidden()
}

/** The `YYYY-MM` a MonthField holds ('' for none). */
export async function readMonth(field: Locator) {
  await field.locator('.mptrig').waitFor()
  return (await field.locator('.mptrig').getAttribute('data-value')) ?? ''
}

/** Empty a clearable MonthField (its 달 비우기 button sits next to the group). */
export async function clearMonth(field: Locator) {
  await field.locator('xpath=..').locator('.mpclr').click()
}

/** A section of 설정 or 관리 (spec 022: a section menu of links, the shown one aria-current="page"; was a tab list). */
export const section = (page: Page, name: string | RegExp) => page.locator('nav.snav').getByRole('link', { name })
