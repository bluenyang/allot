// spec 014 W-4 (S-1, S-7, S-11; V-6), rewritten for spec 019 S-13 (W-10, the canvas board NextHome): the first card
// answers 들어옴 − 보냄 − 빠짐 = 여유 with the bar of where the money goes; what used to be the 들어올 돈 and 나갈 돈
// cards and 여유 어디에 둘까 is in the info box of each number, the 나갈 돈 lines are the 이번 달 rows, and the four
// tabs follow the card. Each test names the 0.1.9 test it stands for (spec 019 A-? W-10 test map). Reads only: it
// writes no data, so it runs against any seeded stack.
import { expect, test, type Page } from '@playwright/test'

const hero = (page: Page) => page.getByRole('region', { name: '현황 요약' })
const kpi = (page: Page, k: 'inc' | 'send' | 'out' | 'rest') => page.locator(`[data-kpi="${k}"]`)
const box = (page: Page) => page.locator('aside.hbox')
const digits = (s: string) => Number(s.replace(/[^\d−-]/g, '').replace('−', '-'))

// was: '(S-1) the hero shows 여유 as the biggest number, with 들어올 돈 and 나갈 돈 in its equation'
test('(S-13, S-14) the card holds 들어옴 − 보냄 − 빠짐 = 여유 as its largest numbers, the basis pill and the bar with its legend', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const h = hero(page)
  await expect(h).toBeVisible()
  await expect(page.locator('header.ph h1')).toHaveText('현황')
  // the line under the head keeps the pay day and the transfer day (and now the card billing day)
  await expect(h.locator('.hsub')).toContainText('월급')
  await expect(h.locator('.hsub')).toContainText('분배')
  await expect(h.getByTestId('home-basis')).toHaveText(/받은 돈 기준|월급 전 · 예상 금액으로|일부는 예상 금액으로/)
  // the four numbers, in order, each a button that shows what makes it
  const group = h.getByRole('group', { name: '이번 달 숫자' })
  await expect(group.getByRole('button')).toHaveCount(4)
  for (const [i, name] of ['들어옴', '보냄', '빠짐', '여유'].entries()) await expect(group.getByRole('button').nth(i)).toHaveAccessibleName(new RegExp(`^${name} `))
  // 들어옴 − 보냄 − 빠짐 = 여유, and the 여유 tile's parts: 보내고 남음 = 들어옴 − 보냄
  const n = async (k: 'inc' | 'send' | 'out' | 'rest') => digits(await kpi(page, k).locator('.kt b').innerText())
  const [i, s, o, r] = [await n('inc'), await n('send'), await n('out'), await n('rest')]
  expect(i - s - o).toBe(r)
  await expect(kpi(page, 'rest').locator('.kparts')).toContainText(`보내고 남음 ₩${(i - s).toLocaleString('ko-KR')}`)
  // the amounts are the largest type on the card
  const sizes = await h.locator('.num').evaluateAll((els) => els.map((e) => parseFloat(getComputedStyle(e).fontSize)))
  expect(parseFloat(await kpi(page, 'rest').locator('.kt b').evaluate((e) => getComputedStyle(e).fontSize))).toBe(Math.max(...sizes))
  // 들어옴 leads to the income page (in its box)
  await kpi(page, 'inc').locator('.kpov').click()
  await expect(box(page).getByRole('link', { name: '수입 →' })).toHaveAttribute('href', '/income')
  // the bar and its legend: one 여유 entry (the seed leaves money over)
  await expect(h.getByRole('group', { name: /들어온 돈 나눔/ })).toBeVisible()
  await expect(h.locator('.klegend')).toContainText('여유')
})

// was: '(S-1, S-7) 들어올 돈, 나갈 돈 and 여유 어디에 둘까 sit under the hero; every 나갈 돈 line links to its menu'
test('(S-13) the income lines, the transfer lines and where 여유 goes are in the boxes; every transfer line links to its menu', async ({ page }) => {
  await page.goto('/')
  await kpi(page, 'inc').locator('.kpov').click()
  await expect(box(page)).toContainText('월급')
  await expect(box(page).getByRole('columnheader')).toHaveText(['항목', '예상', '받음'])
  await kpi(page, 'send').locator('.kpov').click()
  await expect(kpi(page, 'send').locator('.kpov')).toHaveAttribute('aria-pressed', 'true')
  const lines = box(page).locator('a.drow')
  expect(await lines.count(), 'the seed has allocation targets').toBeGreaterThan(0)
  // 돈의 흐름 carries the month shown (?ym=)
  const allowed = (h: string | null) => ['/living', '/spend/subs', '/saving', '/invest'].includes(h ?? '') || /^\/flow\?ym=\d{4}-\d{2}$/.test(h ?? '')
  for (const href of await lines.evaluateAll((els) => els.map((e) => e.getAttribute('href')))) expect(allowed(href), String(href)).toBe(true)
  // the same lines in the 이번 달 tab
  for (const href of await page.locator('a.srow').evaluateAll((els) => els.map((e) => e.getAttribute('href')))) expect(allowed(href), String(href)).toBe(true)
  await kpi(page, 'rest').locator('.kpov').click()
  const place = box(page).getByRole('region', { name: '여유 어디에 둘까' })
  await expect(place).toBeVisible()
  await expect(box(page).getByRole('link', { name: '나누는 방법 고치기' })).toHaveAttribute('href', /^\/flow\?ym=\d{4}-\d{2}$/)
  await expect(box(page).getByRole('button', { name: '이번 달만 다르게' })).toHaveCount(0)
  // closing the box brings 할 일 back
  await box(page).getByRole('button', { name: '닫기' }).click()
  await expect(box(page)).toContainText('할 일')
})

// was: '(S-11) the four old tabs are under 자세히; the card-billing date and the last sync are in the 이번 달 tab'
test('(S-13) the four tabs follow the card; the card-billing date and the last sync are in the line under the head', async ({ page, request }) => {
  const cards = ((await (await request.fetch('/api/state', { headers: { origin: test.info().project.use.baseURL! } })).json()) as { cards: unknown[] }).cards
  await page.goto('/')
  const tabs = page.getByRole('tablist').first()
  await expect(tabs.getByRole('tab')).toHaveText([/이번 달/, /AI 제안/, /예정/, /확인할 것/])
  const [cy, ty] = [(await hero(page).boundingBox())!.y, (await tabs.boundingBox())!.y]
  expect(ty, 'the tabs come after the card').toBeGreaterThan(cy)
  // rc2-10 item 1: the card bill is the cards' own date — there only when the account has a card
  if (cards.length) await expect(hero(page).locator('.hsub')).toContainText('카드 결제')
  else await expect(hero(page).locator('.hsub')).not.toContainText('카드 결제')
  await expect(hero(page).locator('.hsub')).toContainText('마지막 동기화')
  await expect(page.getByRole('heading', { level: 2, name: /자동이체$/ })).toBeVisible()
  await tabs.getByRole('tab', { name: /예정/ }).click()
  await expect(page.getByRole('heading', { level: 2, name: '결제 예정' })).toBeVisible()
  await expect(page.getByText('이체 후 남는 금액')).toBeVisible()
  for (const name of [/AI 제안/, /예정/, /확인할 것/]) {
    await tabs.getByRole('tab', { name }).click()
    await expect(tabs.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true')
  }
  await expect(page.getByRole('button', { name: '확인할 것 추가' })).toBeVisible()
})

// was: '(S-1) at 390 px wide: no horizontal scroll, and the equation stacks'
test('(S-13) at 390 px wide: no horizontal scroll, and the four numbers sit two by two', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(hero(page)).toBeVisible()
  await page.waitForTimeout(300)
  const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
  expect(sw, 'scrollWidth').toBeLessThanOrEqual(iw)
  const tiles = hero(page).locator('[data-kpi]')
  await expect(tiles).toHaveCount(4)
  const pos = await tiles.evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)] }))
  expect(new Set(pos.map((p) => p[0])).size, 'two columns').toBe(2)
  expect(new Set(pos.map((p) => p[1])).size, 'two rows').toBe(2)
  // a chosen number opens in a bottom sheet on a phone
  await kpi(page, 'inc').locator('.kpov').click()
  await expect(page.getByRole('dialog', { name: '들어온 돈' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: '들어온 돈' })).toBeHidden()
})

/** Is the element's box wholly inside the first screen (the viewport, above the phone's bottom bar)? */
async function inFirstScreen(page: Page, sel: ReturnType<Page['locator']>) {
  const b = (await sel.boundingBox())!
  const vh = page.viewportSize()!.height
  // the phone's bottom bar (App.vue nav.botnav) covers the end of the screen; it is hidden on a desktop
  const bars = page.locator('nav.botnav')
  const bar = (await bars.count()) && (await bars.first().isVisible()) ? await bars.first().boundingBox() : null
  const bottom = bar && bar.y < vh ? bar.y : vh
  return b.y >= 0 && b.y + b.height <= bottom
}

// was: '(V-7, A-16) <size>: 여유, 들어올 돈 with its expected amount, 나갈 돈 with its parts, and where 여유 goes are all in the first screen'
for (const [label, size] of [['desktop 1440×900', { width: 1440, height: 900 }], ['phone 390×844', { width: 390, height: 844 }]] as const) {
  test(`(S-13) ${label}: 여유 with its parts, 들어옴 with how it stands to the expected, 보냄, 빠짐 and the legend are all in the first screen`, async ({ page }) => {
    await page.setViewportSize(size)
    await page.goto('/')
    await expect(hero(page)).toBeVisible()
    const items: [string, ReturnType<Page['locator']>][] = [
      ['여유', kpi(page, 'rest')], ['들어옴', kpi(page, 'inc')], ['보냄', kpi(page, 'send')], ['빠짐', kpi(page, 'out')], ['the legend', hero(page).locator('.klegend')],
    ]
    // where 여유 goes is one press away: the 여유 tile opens its box (canvas NextHome); the tile itself is in the first screen
    for (const [what, el] of items) expect(await inFirstScreen(page, el), `${what} is in the first screen`).toBe(true)
    await expect(kpi(page, 'inc').locator('.ks')).toHaveText(/월급 아직|예상대로|예상보다/)
  })
}
