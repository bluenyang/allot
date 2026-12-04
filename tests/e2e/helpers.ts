import { expect, type Locator, type Page } from '@playwright/test'

export const MARK = `E2E-${Date.now().toString(36)}`

/** Open a page by its name and wait for the data to be on screen. */
const PATH = { home: '/', subs: '/spend/subs', events: '/events', dev: '/dev' } as const // 월급 분배's '/pay' is 돈의 흐름
export async function go(page: Page, hash: keyof typeof PATH, tab?: string) {
  await page.goto(PATH[hash])
  // 현황 has no tabs since spec 023 R-4: its number tiles say the data is on screen
  await (hash === 'home' ? page.getByTestId('home-summary') : page.getByRole('tablist').first()).waitFor()
  // a tab, or (spec 022) a view of a segmented control (구독's 목록 / 전환 미리보기 / 변경 일정 / 이체액 계산)
  if (tab) await page.getByRole('tab', { name: tab }).or(page.locator('.seg').getByRole('button', { name: tab })).first().click()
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
  // spec 022: the question is one more Dialog opened over the editor (role=dialog, "… 삭제할까요?"); some still ask in an
  // alertdialog. It is the dialog that comes, found again by its own name.
  const all = page.locator('[role="alertdialog"], [role="dialog"]')
  const n = await all.count()
  await s.getByRole('button', { name: '삭제' }).click()
  await expect(all).toHaveCount(n + 1)
  const [role, label] = await all.last().evaluate((e) => [e.getAttribute('role'), e.getAttribute('aria-label')])
  const ask = page.getByRole(role === 'alertdialog' ? 'alertdialog' : 'dialog', label ? { name: label, exact: true } : {})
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
 * Pick a day in a DateField (kit, spec 022): open its card, step to the month (by years, then months) and press the day.
 * `field` is the field or anything around it (its Field, a dialog part). The stored string is the same `YYYY-MM-DD`.
 */
export async function fillDate(field: Locator, ymd: string) {
  const page = field.page()
  await field.locator('.dptrig').first().click()
  const card = page.locator('.dppop')
  await expect(card).toBeVisible()
  let diff = monthsBetween((await card.locator('[data-ym]').getAttribute('data-ym'))!, ymd.slice(0, 7))
  const steps: [number, string][] = [[12, '뒤 해'], [-12, '앞 해'], [1, '뒤 달'], [-1, '앞 달']]
  const en: Record<string, string> = { '뒤 해': 'Next year', '앞 해': 'Previous year', '뒤 달': 'Next month', '앞 달': 'Previous month' }
  const ko = (await page.locator('html').getAttribute('lang')) !== 'en'
  for (const [n, name] of steps) {
    while (n > 0 ? diff >= n : diff <= n) {
      await card.locator('.mphead').getByRole('button', { name: ko ? name : en[name], exact: true }).click()
      diff -= n
    }
  }
  await card.locator(`[data-ymd="${ymd}"]`).click()
  await expect(card).toBeHidden()
}

/** The `YYYY-MM-DD` a DateField holds ('' for none). */
export async function readDate(field: Locator) {
  await field.locator('.dptrig').first().waitFor()
  return (await field.locator('.dptrig').first().getAttribute('data-value')) ?? ''
}

/**
 * Pick a month in a MonthPicker field (kit, spec 022): open its card, step to the year and press the month. `field` is
 * the picker's group (`d.getByRole('group', { name: '시작 월', exact: true })`) or anything around it. The stored string
 * is the same `YYYY-MM`.
 */
export async function fillMonth(field: Locator, ym: string) {
  const page = field.page()
  await field.locator('.mptrig').first().click()
  const card = page.locator('.mppop')
  await expect(card).toBeVisible()
  const year = async () => Number(await card.locator('[data-year]').getAttribute('data-year'))
  const [prev, next] = [card.locator('.mphead .mpstep').first(), card.locator('.mphead .mpstep').last()]
  let d = Number(ym.slice(0, 4)) - (await year())
  for (; d > 0; d--) await next.click()
  for (; d < 0; d++) await prev.click()
  await expect.poll(year).toBe(Number(ym.slice(0, 4)))
  await card.locator(`[data-ym="${ym}"]`).click()
  await expect(card).toBeHidden()
}

/** The `YYYY-MM` a MonthPicker field holds ('' for none). */
export async function readMonth(field: Locator) {
  await field.locator('.mptrig').first().waitFor()
  return (await field.locator('.mptrig').first().getAttribute('data-value')) ?? ''
}

/** Empty a clearable MonthPicker field: its card's 비우기 (Clear). */
export async function clearMonth(field: Locator) {
  const page = field.page()
  await field.locator('.mptrig').first().click()
  const card = page.locator('.mppop')
  await card.locator('.mpfoot').getByRole('button', { name: /^(비우기|Clear)$/ }).click()
  await expect(card).toBeHidden()
}

/** A section of 설정 or 관리 (spec 022: a section menu of links, the shown one aria-current="page"; was a tab list). */
export const section = (page: Page, name: string | RegExp) => page.locator('nav.snav').getByRole('link', { name })

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/**
 * A field of a form by its label (spec 022: the kit's `.fld`, its label `.lbl`). A DateField, MonthPicker or Dropdown in it
 * is named by the label (aria-labelledby), not wrapped in a role=group as before; `fillDate`/`readDate` take this field.
 * The label may carry `*`, `(선택)` and a 도움말 button after the words.
 */
export const fld = (scope: Locator | Page, label: string) => {
  const page = 'context' in scope ? scope : scope.page() // the inner locator of `has` is relative: built from the page
  return scope.locator('.fld').filter({ has: page.locator('.lbl', { hasText: new RegExp(`^\\s*${esc(label)}\\s*(\\*|\\(선택\\)|\\(optional\\))?\\s*$`, 'i') }) }).last()
}
/** A Seg or Chips group named by a field label, which may end in its 도움말 (Help) button's name. */
export const grpOf = (scope: Locator | Page, label: string) => scope.getByRole('group', { name: new RegExp(`^${esc(label)}( \\*)?( (도움말|Help))?$`) })

/**
 * The text of the first 도움말 (?) button in `scope` (spec 023 R-6: a card's explanation is the ? tooltip after its
 * title): hover until the app's one drawn bubble shows, then read it.
 */
export async function helpText(scope: Locator): Promise<string> {
  const btn = scope.getByRole('button', { name: '도움말', exact: true }).first()
  const tip = scope.page().getByRole('tooltip')
  await expect(async () => {
    await btn.hover()
    await expect(tip).toBeVisible({ timeout: 500 })
  }).toPass()
  return (await tip.textContent()) ?? ''
}
