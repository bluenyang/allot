// spec 012 V-5, V-7: history addresses, and every hash address of 0.1.5 still leads to the same screen.
// The old forms are those App.vue's read() and Spending.vue's checkAdd accepted before (git show
// master:src/App.vue, master:src/pages/Spending.vue).
import { expect, test, type Page } from '@playwright/test'
import { menu, section, sheet } from './helpers'

const ALL_SUBS = '구독 전체 →' // spec 019 S-13: on 현황's 예정 tab (was '구독 전체 보기' beside the payments)
const HOME = '현황' // spec 019 S-13: 현황's title (the month moved into its month field; was /^\d{4}년 \d{1,2}월$/)
const h1 = (page: Page) => page.locator('main h1').first()
const tab = (page: Page, name: string | RegExp) => page.getByRole('tab', { name })
const FLOW = '자금 흐름' // spec 022 R-3: 돈의 흐름 is named 자금 흐름
/** The selected tab, or on 설정 the shown section of its section menu (spec 022: links, aria-current="page"). */
const shown = async (page: Page, name: string | RegExp) => {
  if (new URL(page.url()).pathname.startsWith('/settings')) await expect(section(page, name)).toHaveAttribute('aria-current', 'page')
  else await expect(tab(page, name)).toHaveAttribute('aria-selected', 'true')
}

// [old hash, new path, page title, selected tab (or null)]
const OLD: [string, string, string | RegExp, string | RegExp | null][] = [
  ['#home', '/', HOME, null],
  ['#pay', '/flow', FLOW, null], // spec 019 S-12: #pay → /pay → /flow
  ['#spend', '/spend/general', '지출', /^일반/],
  ['#spend/general', '/spend/general', '지출', /^일반/],
  ['#spend/inst', '/spend/inst', '지출', /^할부/],
  ['#spend/subs', '/spend/subs', '지출', /^구독/],
  ['#spend/nope', '/spend/general', '지출', /^일반/],
  ['#subs', '/spend/subs', '지출', /^구독/],
  ['#events', '/events', '일정', null],
  ['#pending', '/pending', '대기 중인 변경', null],
  ['#history', '/history', '변경 내역', null],
  ['#settings', '/settings/general', '설정', '일반'],
  ['#settings/general', '/settings/general', '설정', '일반'],
  ['#settings/theme', '/settings/theme', '설정', '테마'],
  ['#settings/ai', '/settings/ai', '설정', 'AI·연동'],
  ['#settings/security', '/settings/security', '설정', '로그인·보안'],
  ['#settings/nope', '/settings/general', '설정', '일반'],
  ['#account', '/settings/security', '설정', '로그인·보안'],
  ['#admin', '/admin', '관리', null],
  ['#nope', '/', HOME, null], // not an old app address: the overview as before
]

const pathOf = (page: Page) => { const u = new URL(page.url()); return u.pathname + u.search + u.hash }

for (const [hash, path, title, selected] of OLD) {
  test(`(S-2) /${hash} opens ${path}, with one history entry`, async ({ page }) => {
    await page.goto('about:blank')
    await page.goto(`/${hash}`)
    await expect(h1(page)).toHaveText(title)
    await expect.poll(() => pathOf(page)).toBe(path)
    if (selected) await shown(page, selected)
    await page.goBack()
    await expect.poll(() => page.url()).toBe('about:blank')
  })
}

test('(S-2) #dev opens /dev', async ({ page }) => {
  await page.goto('/#dev')
  await expect.poll(() => pathOf(page)).toBe('/dev')
})

test('(S-2) an old hash typed on a new address is replaced too', async ({ page }) => {
  await page.goto('/flow')
  await expect(h1(page)).toHaveText(FLOW)
  await page.evaluate(() => { location.hash = '#settings/ai' })
  await expect.poll(() => pathOf(page)).toBe('/settings/ai')
  await shown(page, 'AI·연동')
  await page.goBack()
  await expect.poll(() => pathOf(page)).toBe('/flow')
})

test('(S-1) an unknown hash typed on another page shows the overview, as 0.1.5 did', async ({ page }) => {
  await page.goto('/flow')
  await expect(h1(page)).toHaveText(FLOW)
  await page.evaluate(() => { location.hash = '#nope' })
  await expect.poll(() => pathOf(page)).toBe('/')
  await expect(h1(page)).toHaveText(HOME)
})

for (const [from, title] of [
  ['/#subs?add', '구독 추가'], ['/#spend/subs?add', '구독 추가'], ['/#spend/subs?x=1&add', '구독 추가'], ['/#subs?add-x', '구독 추가'], ['/#subs?add=1', '구독 추가'], ['/#subs?add%61', '구독 추가'],
  ['/#spend/general?add', '지출 추가'], ['/#spend/inst?add', '할부 추가'],
  ['/spend/subs?add', '구독 추가'], ['/spend/general?add', '지출 추가'], ['/spend/inst?add', '할부 추가'],
] as const) {
  test(`(S-3) ${from} opens ${title}, and add leaves the address`, async ({ page }) => {
    await page.goto(from)
    await expect(sheet(page, title)).toBeVisible()
    await expect.poll(() => [...new URL(page.url()).searchParams.keys()].some((k) => /^add(?!\w)/.test(k))).toBe(false)
    expect(new URL(page.url()).pathname).toMatch(/^\/spend\/(general|inst|subs)$/)
  })
}

test('(S-3) the add link works on the page that is already open', async ({ page }) => {
  await page.goto('/spend/subs')
  await expect(tab(page, /^구독/)).toHaveAttribute('aria-selected', 'true')
  await page.evaluate(() => { location.hash = '#subs?add' })
  await expect(sheet(page, '구독 추가')).toBeVisible()
})

test('(S-5) an auth error that comes back to /#account shows on 로그인·보안 and leaves the address', async ({ page }) => {
  await page.goto('/?error=state_mismatch#account')
  await shown(page, '로그인·보안')
  await expect(page.getByText('로그인이 중간에 끊겼어요. 다시 해 주세요.')).toBeVisible()
  await expect.poll(() => pathOf(page)).toBe('/settings/security')
  // review 1 F-1: after another tab and Back, the error is not in the address or on screen again
  await section(page, '일반').click()
  await expect.poll(() => pathOf(page)).toBe('/settings/general')
  await page.goBack()
  await expect.poll(() => pathOf(page)).toBe('/settings/security')
  await expect(page.getByText('로그인이 중간에 끊겼어요. 다시 해 주세요.')).toHaveCount(0)
})

test('(S-5) #app-login is left alone: the hand-over screen, not the app', async ({ page }) => {
  await page.goto(`/#app-login?return=${encodeURIComponent('allot://not-listed')}`)
  await expect(page.getByRole('alert')).toBeVisible() // the server refuses an unlisted app address
  expect(new URL(page.url()).hash).toMatch(/^#app-login\?return=/)
  await expect(page.locator('aside.side')).toHaveCount(0)
})

test('(S-1) deep addresses reload to the same screen; /home, unknown addresses and missing tabs', async ({ page }) => {
  await page.goto('/settings/ai')
  await shown(page, 'AI·연동')
  await page.reload()
  await shown(page, 'AI·연동')
  await page.goto('/spend/inst')
  await page.reload()
  await shown(page, /^할부/)
  for (const [from, to] of [['/home', '/'], ['/no/such/page', '/'], ['/spend', '/spend/general'], ['/spend/nope', '/spend/general'], ['/settings', '/settings/general'], ['/settings/nope', '/settings/general'], ['/spend/SUBS', '/spend/general'], ['/PAY', '/']]) {
    await page.goto(from)
    await expect.poll(() => pathOf(page), from).toBe(to)
    await expect(h1(page)).toBeVisible()
  }
})

test('(S-4) menu, tabs and in-page links go to new addresses; Back and Forward go between them, each from the top', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await expect(h1(page)).toHaveText(HOME)
  const side = page.locator('aside.side')
  for (const [name, path] of [[FLOW, '/flow'], ['지출', '/spend/general'], ['일정', '/events'], ['변경 내역', '/history'], ['설정', '/settings/general'], ['현황', '/']] as const) {
    const link = side.getByRole('link', { name, exact: true })
    await link.click()
    await expect.poll(() => pathOf(page), name).toBe(path)
    await expect(link).toHaveAttribute('aria-current', 'page')
  }
  await page.goto('/settings/general')
  await section(page, 'AI·연동').click()
  await expect.poll(() => pathOf(page)).toBe('/settings/ai')
  await page.goto('/')
  await tab(page, /예정/).click()
  await page.getByRole('link', { name: ALL_SUBS }).click()
  await expect.poll(() => pathOf(page)).toBe('/spend/subs')
  // Back and Forward inside the app (no page load: the router's own popstate and scrollBehavior), each
  // starting at the top, as every hash change did — also on a page that was left scrolled (review 2)
  await page.setViewportSize({ width: 1440, height: 400 }) // short, so the pages can scroll
  await menu(page, '지출')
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

test('(S-4) a page keeps its state when you come back; an editor closes when you leave its tab (spec 011 A-13)', async ({ page }) => {
  await page.goto('/spend/subs')
  const search = page.getByRole('searchbox', { name: '구독 검색' })
  await search.fill('E2E-router-kept')
  await page.locator('aside.side').getByRole('link', { name: FLOW, exact: true }).click()
  await expect(h1(page)).toHaveText(FLOW)
  await page.goBack()
  await expect(page.getByRole('searchbox', { name: '구독 검색' })).toHaveValue('E2E-router-kept')
  await search.fill('')
  await page.getByRole('button', { name: '구독 추가', exact: true }).click()
  await expect(sheet(page, '구독 추가')).toBeVisible()
  await page.evaluate(() => { location.hash = '#spend/general' }) // to another tab of the page
  await expect.poll(() => pathOf(page)).toBe('/spend/general')
  await expect(sheet(page, '구독 추가')).toHaveCount(0)
})

test('(S-4) a page whose code cannot be loaded says so', async ({ page }) => {
  await page.route(/\/assets\/Spend-[^/]+\.js$/, (r) => r.abort())
  await page.goto('/spend/general')
  await expect(page.locator('.page-load-error')).toBeVisible()
  await expect(page.getByRole('button', { name: '새로고침' })).toBeVisible()
})

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 } })
  test('(V-7) the bottom bar and the 더보기 sheet go to new addresses, with no sideways scroll', async ({ page }) => {
    await page.goto('/')
    const bar = page.getByRole('navigation', { name: '메뉴' }).last()
    for (const [label, path] of [[FLOW, '/flow'], ['일정', '/events'], ['현황', '/']] as const) {
      await bar.getByRole('link', { name: label }).click()
      await expect.poll(() => pathOf(page), label).toBe(path)
      await expect(bar.getByRole('link', { name: label })).toHaveAttribute('aria-current', 'page')
    }
    const more = page.getByRole('dialog', { name: '더보기' })
    for (const [label, path] of [['지출', '/spend/general'], ['변경 내역', '/history'], ['설정', '/settings/general']] as const) {
      await bar.getByRole('button', { name: '더보기' }).click()
      await more.getByRole('link', { name: label }).click()
      await expect.poll(() => pathOf(page), label).toBe(path)
      await expect(more).toBeHidden()
      const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth])
      expect(sw, `${path} scrollWidth`).toBeLessThanOrEqual(cw)
    }
  })
})
