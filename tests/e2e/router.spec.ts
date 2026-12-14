// spec 012 V-5, V-7: history addresses, and every hash address of 0.1.5 still leads to the same screen.
// The old forms are those App.vue's read() and Spending.vue's checkAdd accepted before (git show
// master:src/App.vue, master:src/pages/Spending.vue).
import { expect, test, type Page } from '@playwright/test'

import { menu, section, sheet } from './helpers'

// spec 019 S-13, spec 022: the link to all subscriptions is an OpenLink; 현황's 예정 tab is gone (the user, 2026-12-08), so
// it is the side box 결제 예정's (was '구독 열기' on the 예정 tab, '구독 전체 →' before)
const ALL_SUBS = '결제 예정 열기'
const HOME = '현황' // spec 019 S-13: 현황's title (the month moved into its month field; was /^\d{4}년 \d{1,2}월$/)
const h1 = (page: Page) => page.locator('main h1').first()
const tab = (page: Page, name: string | RegExp) => page.getByRole('tab', { name })
const FLOW = '자금 흐름' // spec 022 R-3: 돈의 흐름 (user 2026-12-04: 자금 흐름 → 흐름; 2026-12-14: back to 자금 흐름)

const pathOf = (page: Page) => {
  const u = new URL(page.url())
  return u.pathname + u.search + u.hash
}

test('(S-4) menu, tabs and in-page links go to new addresses; Back and Forward go between them, each from the top', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await expect(h1(page)).toHaveText(HOME)
  const side = page.locator('aside[data-testid="side"]')
  for (const [name, path] of [
    [FLOW, '/flow'],
    ['일반 지출', '/spend/general'],
    ['일정', '/events'],
    ['변경 내역', '/history'],
    ['설정', '/settings/general'],
    ['현황', '/'],
  ] as const) {
    const link = side.getByRole('link', { name, exact: true })
    await link.click()
    await expect.poll(() => pathOf(page), name).toBe(path)
    await expect(link).toHaveAttribute('aria-current', 'page')
  }
  await page.goto('/settings/general')
  await section(page, 'AI·연동').click()
  await expect.poll(() => pathOf(page)).toBe('/settings/ai')
  await page.goto('/')
  await page.getByRole('link', { name: ALL_SUBS }).first().click()
  await expect.poll(() => pathOf(page)).toBe('/spend/subs')
  // Back and Forward inside the app (no page load: the router's own popstate and scrollBehavior), each
  // starting at the top, as every hash change did — also on a page that was left scrolled (review 2)
  await page.setViewportSize({ width: 1440, height: 400 }) // short, so the pages can scroll
  await menu(page, '일반 지출')
  await tab(page, /^구독/).click()
  await expect.poll(() => pathOf(page)).toBe('/spend/subs')
  const scrolled = async () => {
    await page.evaluate(() => window.scrollTo(0, 300))
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  }
  await scrolled()
  await menu(page, '변경 내역')
  await expect(h1(page)).toHaveText('변경 내역')
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
  await scrolled()
  await page.goBack()
  await expect.poll(() => pathOf(page)).toBe('/spend/subs')
  await expect(tab(page, /^구독/)).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
  await scrolled()
  await page.goForward()
  await expect.poll(() => pathOf(page)).toBe('/history')
  await expect(h1(page)).toHaveText('변경 내역')
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
})

test('(S-4) a page keeps its state when you come back; an editor closes when you leave its tab (spec 011 A-13)', async ({
  page,
}) => {
  await page.goto('/spend/subs')
  const search = page.getByRole('searchbox', { name: '구독 검색' })
  await search.fill('E2E-router-kept')
  await page
    .locator('aside[data-testid="side"]')
    .getByRole('link', { name: FLOW, exact: true })
    .click()
  await expect(h1(page)).toHaveText(FLOW)
  await page.goBack()
  await expect(page.getByRole('searchbox', { name: '구독 검색' })).toHaveValue('E2E-router-kept')
  await search.fill('')
  await page.getByRole('button', { name: '구독 추가', exact: true }).click()
  await expect(sheet(page, '구독 추가')).toBeVisible()
  await page.evaluate(() => {
    location.hash = '#spend/general'
  }) // to another tab of the page
  await expect.poll(() => pathOf(page)).toBe('/spend/general')
  await expect(sheet(page, '구독 추가')).toHaveCount(0)
})

test('(S-4) a page whose code cannot be loaded says so', async ({ page }) => {
  await page.route(/\/assets\/Spend-[^/]+\.js$/, (r) => r.abort())
  await page.goto('/spend/general')
  await expect(page.getByTestId('page-load-error')).toBeVisible()
  await expect(page.getByRole('button', { name: '새로고침' })).toBeVisible()
})

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 } })
  test('(V-7) the bottom bar and the 더보기 sheet go to new addresses, with no sideways scroll', async ({
    page,
  }) => {
    await page.goto('/')
    const bar = page.getByRole('navigation', { name: '메뉴' }).last()
    for (const [label, path] of [
      [FLOW, '/flow'],
      ['일정', '/events'],
      ['현황', '/'],
    ] as const) {
      await bar.getByRole('link', { name: label }).click()
      await expect.poll(() => pathOf(page), label).toBe(path)
      await expect(bar.getByRole('link', { name: label })).toHaveAttribute('aria-current', 'page')
    }
    const more = page.getByRole('dialog', { name: '더보기' })
    for (const [label, path] of [
      ['일반 지출', '/spend/subs'],
      ['변경 내역', '/history'],
      ['설정', '/settings/general'],
    ] as const) {
      await bar.getByRole('button', { name: '더보기' }).click()
      await more.getByRole('link', { name: label }).click()
      await expect.poll(() => pathOf(page), label).toBe(path)
      await expect(more).toBeHidden()
      const [sw, cw] = await page.evaluate(() => [
        document.documentElement.scrollWidth,
        document.documentElement.clientWidth,
      ])
      expect(sw, `${path} scrollWidth`).toBeLessThanOrEqual(cw)
    }
  })
})
