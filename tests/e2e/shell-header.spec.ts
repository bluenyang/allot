// The fixed header (spec 025): search, notices, the account menu and sign-out moved from the sidebar to a header over the
// content column; the sidebar keeps the menu, the theme switch, settings and a workspace switcher that cannot be pressed
// yet. Desktop width only (the phone keeps its own head, R-7). It writes nothing: the sign-out button is never pressed (the
// tests share one session), and the not-admin case answers /api/me in the browser only.
import { expect, test, type Page } from '@playwright/test'

const side = (page: Page) => page.locator('aside[data-testid="side"]')
const header = (page: Page) => page.getByTestId('top-bar')
const accountButton = (page: Page) => header(page).getByRole('button', { name: /계정 메뉴$/ })

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
})

test('(spec 025 R-1–R-4) the header holds search, notices, the account and sign-out; the sidebar no longer does, and the header stays at the top while the page scrolls', async ({
  page,
}) => {
  await page.goto('/flow')
  const head = header(page)
  await expect(head).toBeVisible()
  await expect(head.getByRole('button', { name: '검색 열기 (Ctrl+K)' })).toBeVisible()
  await expect(head.getByRole('button', { name: /^알림 · 읽지 않음 \d+건$/ })).toBeVisible()
  await expect(accountButton(page)).toBeVisible()
  await expect(head.getByRole('button', { name: '로그아웃', exact: true })).toBeVisible()

  const s = side(page)
  await expect(s.getByRole('link', { name: '자금 흐름', exact: true })).toBeVisible()
  await expect(s.getByRole('link', { name: '설정', exact: true })).toBeVisible()
  await expect(s.getByRole('radiogroup', { name: '테마' })).toBeVisible()
  for (const name of ['검색 열기 (Ctrl+K)', '로그아웃'])
    await expect(s.getByRole('button', { name, exact: true })).toHaveCount(0)
  await expect(s.getByRole('button', { name: /^알림 · / })).toHaveCount(0)
  await expect(s.getByRole('link', { name: '관리', exact: true })).toHaveCount(0)

  // the header's search box opens the search, as the sidebar's did
  await head.getByRole('button', { name: '검색 열기 (Ctrl+K)' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // it stays at the top while the page scrolls
  await page.mouse.wheel(0, 1500)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  await expect.poll(async () => (await head.boundingBox())?.y).toBe(0)
})

test('(spec 025 R-3) the account menu by keyboard: 로그인·보안 goes to the settings tab, 관리 to the admin screen; a user who is not an admin has no 관리', async ({
  page,
}) => {
  await page.goto('/')
  const btn = accountButton(page)
  await btn.focus()
  await page.keyboard.press('Enter')
  const menu = page.getByRole('menu')
  await expect(menu).toBeVisible()
  await expect(btn).toHaveAttribute('aria-expanded', 'true')
  await expect(menu.getByRole('menuitem')).toHaveText(['로그인·보안', '관리'])
  await expect(menu.getByRole('menuitem', { name: '로그인·보안' })).toBeFocused()
  await expect(menu.getByRole('menuitem', { name: '로그아웃' })).toHaveCount(0)
  // Esc closes it and gives the focus back
  await page.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)
  await expect(btn).toBeFocused()

  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await expect.poll(() => new URL(page.url()).pathname).toBe('/settings/security')
  await expect(page.getByRole('menu')).toHaveCount(0)

  await btn.focus()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('menuitem', { name: '관리' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect.poll(() => new URL(page.url()).pathname).toBe('/admin')

  // a user who is not an admin: /api/me answered in this browser only
  await page.route('**/api/me', async (route) => {
    const r = await route.fetch()
    const body = (await r.json()) as { user: Record<string, unknown> }
    await route.fulfill({ response: r, json: { ...body, user: { ...body.user, role: 'user' } } })
  })
  await page.goto('/')
  await accountButton(page).click()
  await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText(['로그인·보안'])
})

test('(spec 025 R-5, R-6) the workspace switcher sits at the bottom of the sidebar and cannot be pressed, open or folded', async ({
  page,
}) => {
  await page.goto('/')
  const s = side(page)
  const ws = s.getByTestId('workspace')
  await expect(ws).toHaveAttribute('aria-disabled', 'true')
  await expect(ws).toHaveAccessibleName('내 워크스페이스 · 준비 중')
  await expect(ws).toContainText('개인')
  await ws.click({ force: true })
  await expect.poll(() => new URL(page.url()).pathname).toBe('/')

  await page.getByRole('button', { name: '사이드바 접기' }).click()
  try {
    const folded = side(page).getByTestId('workspace')
    await expect(folded).toHaveAttribute('aria-disabled', 'true')
    await expect(folded).toHaveAccessibleName('내 워크스페이스 · 준비 중')
    for (const name of ['검색 열기 (Ctrl+K)'])
      await expect(side(page).getByRole('button', { name, exact: true })).toHaveCount(0)
    await expect(side(page).getByRole('link', { name: '관리', exact: true })).toHaveCount(0)
    await folded.click({ force: true })
    await expect.poll(() => new URL(page.url()).pathname).toBe('/')
  } finally {
    await page.getByRole('button', { name: '사이드바 펼치기' }).click()
  }
})
