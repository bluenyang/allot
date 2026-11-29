// spec 019 V-6 (the user's design rules) and the parity rule for reshaped inputs (AGENTS.md): checks of the
// shared parts of the 0.1.10 design (S-3 … S-7). The screens' own checks (현황, 돈의 흐름) join in W-9/W-10.
// Every test puts back what it made, also when it fails.
import { expect, test, type APIRequestContext } from '@playwright/test'
import { MARK as RUN, fillDate, fillMonth, go, readDate, readMonth, saveSheet, sheet } from './helpers'

const MARK = `${RUN}-dr`
type State = { subscriptions: { id: string; name: string; nextDate: string }[]; events: { id: string; title: string; when: string }[] }
const state = async (request: APIRequestContext) => (await (await request.get('/api/state')).json()) as State

test.afterEach(async ({ request }) => {
  const s = await state(request)
  for (const x of s.subscriptions.filter((x) => x.name.startsWith(MARK))) await request.delete(`/api/subscriptions/${x.id}`)
  for (const e of s.events.filter((x) => x.title.startsWith(MARK))) await request.delete(`/api/events/${e.id}`)
})

test('(V-6 c; S-4) no native select, date or month input on the screens and in their editors', async ({ page }) => {
  const native = () => page.locator('select, input[type="date"], input[type="month"], input[type="datetime-local"], input[type="week"]').count()
  for (const path of ['/', '/income', '/pay', '/living', '/spend/general', '/spend/subs', '/saving', '/invest', '/events', '/pending', '/history', '/settings/general']) {
    await page.goto(path)
    await page.locator('main').first().waitFor()
    expect(await native(), path).toBe(0)
  }
  await go(page, 'subs', '목록')
  await page.getByRole('button', { name: '구독 추가' }).click()
  const s = sheet(page, '구독 추가')
  await s.getByLabel('서비스 이름').fill(`${MARK}-n`)
  await s.getByRole('button', { name: '다음' }).click()
  expect(await native(), 'subscription editor').toBe(0)
  await s.getByRole('button', { name: '취소' }).click()
})

test('(S-4 parity) a month range into the next year and a leap day stored before the redesign read back and save unchanged', async ({ page, request }) => {
  // stored the way rc.1 stored them (through the API, not this screen)
  expect((await request.post('/api/events', { data: { when: '2031-11~2032-02', kind: '저축', title: `${MARK}-ev`, state: 'todo' } })).status()).toBeLessThan(300)
  expect((await request.post('/api/subscriptions', { data: { name: `${MARK}-sub`, category: 'tool', plan: 'p', amount: 1000, currency: 'KRW', vat: 0, cycle: 'monthly', status: 'active', nextDate: '2032-02-29', path: 'direct', verified: false } })).status()).toBeLessThan(300)

  await go(page, 'events', '타임라인')
  await page.getByRole('button', { name: `${MARK}-ev 수정` }).first().click() // a range into the next year shows in both years
  let e = sheet(page, '이벤트 수정')
  expect(await readMonth(e.getByRole('group', { name: '시작 월', exact: true }))).toBe('2031-11')
  expect(await readMonth(e.getByRole('group', { name: '끝 월', exact: true }))).toBe('2032-02')
  await saveSheet(page, '이벤트 수정')
  expect((await state(request)).events.find((x) => x.title === `${MARK}-ev`)?.when).toBe('2031-11~2032-02')
  // picked again in the new field: the same string form
  await page.getByRole('button', { name: `${MARK}-ev 수정` }).first().click() // a range into the next year shows in both years
  e = sheet(page, '이벤트 수정')
  await fillMonth(e.getByRole('group', { name: '끝 월', exact: true }), '2032-03')
  await saveSheet(page, '이벤트 수정')
  expect((await state(request)).events.find((x) => x.title === `${MARK}-ev`)?.when).toBe('2031-11~2032-03')

  await go(page, 'subs', '목록')
  await page.getByRole('button', { name: `${MARK}-sub 수정` }).click()
  const s = sheet(page, '구독 수정')
  await s.getByRole('button', { name: '다음' }).click()
  expect(await readDate(s.getByRole('group', { name: '다음 결제일' }))).toBe('2032-02-29')
  await saveSheet(page, '구독 수정')
  expect((await state(request)).subscriptions.find((x) => x.name === `${MARK}-sub`)?.nextDate).toBe('2032-02-29')
  await page.getByRole('button', { name: `${MARK}-sub 수정` }).click()
  const s2 = sheet(page, '구독 수정')
  await s2.getByRole('button', { name: '다음' }).click()
  await fillDate(s2.getByRole('group', { name: '다음 결제일' }), '2033-02-28')
  await saveSheet(page, '구독 수정')
  expect((await state(request)).subscriptions.find((x) => x.name === `${MARK}-sub`)?.nextDate).toBe('2033-02-28')
})

for (const [name, size] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 800 }]] as const) {
  test(`(S-5) the editor is the kit's big dialog, a bottom sheet on a phone; Escape closes it and the focus goes back (${name})`, async ({ page }) => {
    await page.setViewportSize(size)
    await go(page, 'subs', '목록')
    const opener = page.getByRole('button', { name: '구독 추가' })
    await opener.click()
    const s = sheet(page, '구독 추가')
    await page.waitForFunction(() => document.querySelector('.modal')?.getAnimations().every((a) => a.playState === 'finished'))
    const box = (await page.locator('.modal').boundingBox())!
    const input = (await s.getByLabel('서비스 이름').boundingBox())!
    expect(Math.round(input.height)).toBe(44)
    expect(await s.getByLabel('서비스 이름').evaluate((e) => getComputedStyle(e).fontSize)).toBe('15px')
    if (name === 'desktop') {
      expect(box.width).toBeGreaterThanOrEqual(600)
      expect(box.width).toBeLessThanOrEqual(720)
    } else {
      expect(Math.round(box.width)).toBe(390)
      expect(Math.round(box.y + box.height)).toBe(800) // sits on the bottom edge
    }
    await page.keyboard.press('Escape')
    await expect(s).toBeHidden()
    await expect(opener).toBeFocused()
  })
}

test('(V-6 b, d; S-3, S-6) the shared parts: drawn tooltips on hover and focus, Escape hides them; no text in bar segments; amounts and names not cut; markers keep their slot', async ({ page }) => {
  for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size)
    await page.goto('/dev')
    await page.getByRole('tab', { name: '공통 부품' }).click()
    const tip = page.getByRole('tooltip')
    // icon button: its name is the tooltip's text; hover shows it, leaving hides it; no browser title anywhere
    const edit = page.getByRole('button', { name: '고치기' })
    await edit.hover()
    await expect(tip).toHaveText('고치기')
    await page.mouse.move(0, 0)
    await expect(tip).toBeHidden()
    expect(await page.locator('main [title]').count()).toBe(0)
    // bar: each segment is focusable with its tooltip (keyboard), Escape hides it; the segments hold no text
    const segs = page.locator('.kseg')
    expect(await segs.count()).toBe(5)
    expect((await segs.allTextContents()).join('')).toBe('')
    await segs.first().focus()
    await page.keyboard.press('Tab') // keyboard focus (focus-visible) on the second segment
    await expect(tip).toHaveText(/^빠짐 \d+%$/)
    await page.keyboard.press('Escape')
    await expect(tip).toBeHidden()
    await expect(page.locator('.klegend')).toContainText('생활')
    // nothing cut: amounts and names show whole
    const cut = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.kp .kt b, .kp .kt small, .ira .na, .irt .nn, .irt small')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent))
    expect(cut).toEqual([])
    // markers: every state in the same 64px slot
    const widths = await page.locator('.mk').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().width)))
    expect(widths).toEqual([64, 64, 64, 64])
    // no page-wide horizontal scroll
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  }
})

test('(V-6 d; S-7) the shell: no browser title; its icon buttons and the folded menu show drawn tooltips; 돈의 흐름 in the menu with the canvas icon', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const side = page.locator('aside.side')
  await side.waitFor()
  try {
    expect(await page.locator('aside.side [title], header.topbar [title], nav.botnav [title]').count()).toBe(0)
    await expect(side.getByRole('link', { name: '돈의 흐름', exact: true })).toBeVisible()
    const tip = page.getByRole('tooltip')
    for (const name of ['사이드바 접기', '로그아웃']) {
      await side.getByRole('button', { name }).hover()
      await expect(tip, name).toHaveText(name)
    }
    await page.getByRole('button', { name: /^알림/ }).hover()
    await expect(tip).toHaveText('알림')
    // folded: the names move into tooltips (hover and keyboard focus)
    await side.getByRole('button', { name: '사이드바 접기' }).click()
    await side.getByRole('link', { name: '돈의 흐름' }).hover()
    await expect(tip).toHaveText('돈의 흐름')
    await page.mouse.move(700, 450)
    await expect(tip).toBeHidden()
    await side.getByRole('link', { name: '일정' }).focus()
    await page.keyboard.press('Tab')
    await expect(tip).toHaveText('대기 중인 변경')
    await page.keyboard.press('Escape')
    await expect(tip).toBeHidden()
  } finally {
    if (await side.getByRole('button', { name: '사이드바 펼치기' }).count()) await side.getByRole('button', { name: '사이드바 펼치기' }).click()
  }
})

// spec 019 V-6 a–g on 현황 (W-10, S-13; the canvas board NextHome). Reads only, apart from the to-check rows the
// parity test makes (removed after it).
test.describe('현황', () => {
  const NAMES = '.home .kp .kt b, .home .kp .kt small, .home .sa b, .home .nn, .home .sn small, .home .pn b, .home .pa, .home .klegend > span, .home .hdet .amt, .home .hdet .nm, .home .hdet .big, .home .prow b.num'
  /** Amounts and names that do not show whole (V-6 b). */
  const cutOnes = (page: import('@playwright/test').Page) => page.evaluate((sel) => [...document.querySelectorAll<HTMLElement>(sel)]
    .filter((e) => getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent), NAMES)
  const noHScroll = (page: import('@playwright/test').Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)
  /** Every button and link of the card and the tab row, with where it is. */
  const places = (page: import('@playwright/test').Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.hcard button, .hcard a, .home [role="tab"]')]
    .map((e) => { const r = e.getBoundingClientRect(); return `${e.getAttribute('aria-label') ?? e.textContent?.trim()}@${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)}x${Math.round(r.height)}` }))
  const ready = async (page: import('@playwright/test').Page) => { await page.goto('/'); await page.getByRole('region', { name: '현황 요약' }).waitFor(); await page.waitForTimeout(300) }

  for (const dark of [false, true]) {
    const theme = dark ? ' (g, dark)' : ''
    const setTheme = (page: import('@playwright/test').Page) => (dark ? page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark')) : Promise.resolve())

    test(`(V-6 a) the card's buttons and the tabs keep their places through tabs, a chosen number and a month step${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await ready(page)
      await setTheme(page)
      const before = await places(page)
      for (const name of [/AI 제안/, /예정/, /확인할 것/, /이번 달/]) {
        await page.getByRole('tab', { name }).click()
        expect(await places(page), `tab ${name}`).toEqual(before)
      }
      for (const k of ['inc', 'send', 'out', 'rest', 'rest']) {
        await page.locator(`[data-kpi="${k}"] .kpov`).click()
        expect((await places(page)).map((x) => x.replace(/^.*@/, '')), `number ${k}`).toEqual(before.map((x) => x.replace(/^.*@/, '')))
      }
      const step = page.getByRole('region', { name: '현황 요약' }).getByRole('button', { name: '다음 달' })
      const at = await step.boundingBox()
      await step.click()
      expect(await step.boundingBox(), 'the month step stays under the pointer').toEqual(at)
      await page.getByRole('region', { name: '현황 요약' }).getByRole('button', { name: '이번 달로' }).click()
    })

    test(`(V-6 b, c, e, f) nothing cut at 1440 and 390, no native pickers, the numbers and the bar in the first screen at 1519×798, no sideways scroll at 390${theme}`, async ({ page }) => {
      for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
        await page.setViewportSize(size)
        await ready(page)
        await setTheme(page)
        for (const tab of [/이번 달/, /AI 제안/, /예정/, /확인할 것/]) {
          await page.getByRole('tab', { name: tab }).click()
          await page.waitForTimeout(150)
          expect(await cutOnes(page), `${size.width} ${tab}`).toEqual([])
          expect(await page.locator('select, input[type="date"], input[type="month"]').count()).toBe(0)
          expect(await noHScroll(page), `${size.width} ${tab}: no sideways scroll`).toBe(true)
        }
        if (size.width > 760) {
          for (const k of ['inc', 'send', 'out', 'rest']) {
            await page.locator(`[data-kpi="${k}"] .kpov`).click()
            expect(await cutOnes(page), `box ${k}`).toEqual([])
          }
        }
      }
      await page.setViewportSize({ width: 1519, height: 798 })
      await ready(page)
      await setTheme(page)
      for (const sel of ['[data-kpi="inc"]', '[data-kpi="send"]', '[data-kpi="out"]', '[data-kpi="rest"]', '.hcard .kbar', '.hcard .klegend']) {
        const b = (await page.locator(sel).boundingBox())!
        expect(b.y >= 0 && b.y + b.height <= 798, `${sel} in the first screen`).toBe(true)
      }
    })

    test(`(V-6 d) icon buttons and month steps: a name, the drawn tooltip on hover and keyboard focus, Escape hides it; no browser title${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await ready(page)
      await setTheme(page)
      const tip = page.getByRole('tooltip')
      expect(await page.locator('.home [title]').count()).toBe(0)
      const card = page.getByRole('region', { name: '현황 요약' })
      await card.getByRole('button', { name: '이전 달' }).hover()
      await expect(tip).toHaveText('이전 달')
      await page.mouse.move(0, 0)
      await expect(tip).toBeHidden()
      // keyboard focus: from the previous-month step, Tab reaches the month trigger, then the next-month step
      await card.getByRole('button', { name: '이전 달' }).focus()
      await page.keyboard.press('Tab')
      await page.keyboard.press('Tab')
      await expect(tip).toHaveText('다음 달')
      await page.keyboard.press('Escape')
      await expect(tip).toBeHidden()
      // the CSV button names what it saves
      await card.getByRole('button', { name: /요약을 CSV로 내려받기$/ }).hover()
      await expect(tip).toHaveText(/요약을 CSV로 내려받기$/)
      // the box's close button
      await page.locator('[data-kpi="inc"] .kpov').click()
      const close = page.locator('aside.hbox').getByRole('button', { name: '닫기' })
      await close.hover()
      await expect(tip).toHaveText('닫기')
      // every icon button on the page has a name
      expect(await page.locator('.home .ib:not([aria-label])').count()).toBe(0)
      // a bar segment: focusable, its tooltip names the part and its amount, no text inside
      expect((await page.locator('.hcard .kseg').allTextContents()).join('')).toBe('')
      await page.locator('.hcard .kseg').first().focus()
      await page.keyboard.press('Tab')
      await expect(tip).toHaveText(/₩[\d,]+ · \d+%/)
    })
  }
})
