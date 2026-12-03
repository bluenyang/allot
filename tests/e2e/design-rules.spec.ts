// spec 019 V-6 (the user's design rules) and the parity rule for reshaped inputs (AGENTS.md): checks of the
// shared parts of the 0.1.10 design (S-3 … S-7), and 돈의 흐름's own (W-9, at the end). 현황's join in W-10.
// Every test puts back what it made, also when it fails.
import { expect, test, type APIRequestContext } from '@playwright/test'
import { MARK as RUN, fillDate, fillMonth, go, readDate, readMonth, saveSheet, sheet } from './helpers'
import { payBox } from './flow-helpers'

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
  for (const path of ['/', '/income', '/flow', '/living', '/spend/general', '/spend/subs', '/saving', '/invest', '/events', '/pending', '/history', '/settings/general']) {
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
    // the tooltip: name, amount and share (A-67: '{이름} {금액} · {몫}', as the canvas); /dev's made-up 빠짐 is 300,000 of 2,500,000
    await expect(tip).toHaveText('빠짐 30만 · 12%')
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

test('(V-6 d; S-7) the shell: no browser title; its icon buttons and the folded menu show drawn tooltips; 자금 흐름 in the menu with the canvas icon', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const side = page.locator('aside.side')
  await side.waitFor()
  try {
    expect(await page.locator('aside.side [title], header.topbar [title], nav.botnav [title]').count()).toBe(0)
    await expect(side.getByRole('link', { name: '자금 흐름', exact: true })).toBeVisible()
    const tip = page.getByRole('tooltip')
    for (const name of ['사이드바 접기', '로그아웃']) {
      await side.getByRole('button', { name }).hover()
      await expect(tip, name).toHaveText(name)
    }
    await page.getByRole('button', { name: /^알림/ }).hover()
    await expect(tip).toHaveText('알림')
    // folded: the names move into tooltips (hover and keyboard focus)
    await side.getByRole('button', { name: '사이드바 접기' }).click()
    await side.getByRole('link', { name: '자금 흐름' }).hover()
    await expect(tip).toHaveText('자금 흐름')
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

test('(V-6 d; S-3, S-4, S-5, S-7) the header month steps, the month card\'s year steps and the bottom sheet\'s close show drawn tooltips (review rc2-r1 F-4)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const tip = page.getByRole('tooltip')
  // the month field's steps on 수입's head card (spec 020 R-5: the month moved there from the shell bar)
  await page.goto('/income')
  const nav = page.getByRole('group', { name: '달 선택' })
  await nav.waitFor()
  for (const name of ['이전 달', '다음 달']) {
    await nav.getByRole('button', { name }).hover()
    await expect(tip, name).toHaveText(name)
  }
  // the month card's year steps (돈의 흐름's head month field)
  await page.goto('/flow')
  await page.getByTestId('flow').waitFor()
  await page.getByRole('group', { name: '달 고르기' }).locator('.mptrig').click()
  const card = page.locator('.mppop')
  await expect(card).toBeVisible()
  for (const name of ['이전 해', '다음 해']) {
    await card.getByRole('button', { name }).hover()
    await expect(tip, name).toHaveText(name)
  }
  await page.keyboard.press('Escape')
  await expect(card).toBeHidden()
  // the bottom sheet's close (the phone's 더보기)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('navigation', { name: '메뉴' }).last().getByRole('button', { name: '더보기' }).click()
  const sh = page.getByRole('dialog', { name: '더보기' })
  await expect(sh).toBeVisible()
  await sh.getByRole('button', { name: '닫기' }).hover()
  // a modal dialog hides the rest of the page from the accessibility tree, the one bubble too (the button's own name
  // says the same): look for the drawn bubble itself
  await expect(page.locator('#allot-tip')).toBeVisible()
  await expect(page.locator('#allot-tip')).toHaveText('닫기')
  expect(await sh.locator('[title]').count(), 'no browser title in the sheet').toBe(0)
  await page.keyboard.press('Escape')
  await expect(sh).toBeHidden()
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

// V-8 (the canvas comparison, test/rc2 v8-compare c1 … c11): 현황 and 돈의 흐름 look as the boards NextHome / NextFlow.
// Reads only. Colours are compared with the token they should take (`tok`), so both themes are checked the same way.
test.describe('V-8 canvas parity', () => {
  type P = import('@playwright/test').Page
  type L = import('@playwright/test').Locator
  /** The computed colour of a token (any colour token of src/style.css). */
  const tok = (page: P, name: string) => page.evaluate((n) => {
    const e = document.createElement('i')
    e.style.color = `var(--${n})`
    document.body.append(e)
    const c = getComputedStyle(e).color
    e.remove()
    return c
  }, name)
  const cssOf = (l: L, prop: string) => l.evaluate((e, p) => getComputedStyle(e).getPropertyValue(p), prop)
  const themes = ['light', 'dark'] as const
  /**
   * The theme for the reads that follow: the media query too (a saved 'system' theme takes it), after the saved
   * preferences are applied; reduced motion, so a button's colour transition does not show a colour between the two.
   */
  const setTheme = async (page: P, theme: (typeof themes)[number]) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    await page.waitForLoadState('networkidle')
    await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme)
  }


  /** The tokens a phase chip of number n takes (kit BANDC: 1 grey, 2 green, 3 slate, then again). */
  const phaseTok = (n: number) => [['fill', 'text-2'], ['primary-soft', 'primary-text'], ['phase3-soft', 'phase3-text']][(n - 1) % 3]!
  const phaseNo = async (l: L) => Number(/(\d+)단계/.exec((await l.textContent()) ?? '')?.[1] ?? 0)


  test('(c7) the month field says \'· 지금\' on this month, and the card marks this month \'지금\'', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    for (const path of ['/']) {
      await page.goto(path)
      const trig = page.locator('main .mptrig').first()
      await trig.waitFor()
      const ym = (await trig.getAttribute('data-value'))!
      const [y, m] = ym.split('-').map(Number)
      await expect(trig, path).toHaveText(`${y}년 ${m}월 · 지금`)
      for (const w of [1519, 1440]) {
        await page.setViewportSize({ width: w, height: 900 })
        expect(await trig.locator('.mpval > span').evaluate((e) => e.scrollWidth <= e.clientWidth), `${path} ${w}: the month shows whole`).toBe(true)
        if (path === '/') {
          const [a, b] = await Promise.all([page.locator('.hph .hmonth').boundingBox(), page.locator('.hph .ph-a').boundingBox()])
          expect(Math.abs(a!.y + a!.height / 2 - (b!.y + b!.height / 2)), `${w}: 현황's head on one row`).toBeLessThan(4)
        }
      }
      await trig.click()
      const card = page.locator('.mppop')
      await expect(card.locator(`[data-ym="${ym}"] .mpm`)).toHaveText('지금')
      await expect(card.locator(`[data-ym="${ym}"]`)).toHaveAttribute('aria-label', /, 지금$/)
      await page.keyboard.press('Escape')
      await page.locator('main').getByRole('button', { name: '다음 달' }).first().click()
      await expect(trig, `${path}: another month`).not.toContainText('지금')
    }
  })

  for (const theme of themes) {
    test(`(c8) a to-do card in 현황's box has the warning line of the kit (${theme})`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/')
      await page.locator('.hcard').waitFor()
      await setTheme(page, theme)
      const todo = page.locator('.home .todo')
      test.skip((await todo.count()) === 0, 'no to-do on this seed today')
      expect(await cssOf(todo.first(), 'border-top-color')).toBe(await tok(page, 'warn-line'))
    })
  }

  for (const theme of themes) {
    test(`(c9) 현황's fixed-cost trend is the kit's small columns: 74px high, bars 70% wide up to 56px, the month muted but the shown one (${theme})`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/')
      const tr = page.locator('.trend')
      await tr.waitFor()
      await setTheme(page, theme)
      expect((await tr.boundingBox())!.height).toBe(74)
      const bars = tr.locator('.tb')
      let tallest = 0
      for (const b of await bars.all()) {
        const col = (await b.boundingBox())!
        const bar = (await b.locator('i').boundingBox())!
        expect(Math.abs(bar.width - col.width * 0.7)).toBeLessThan(1)
        tallest = Math.max(tallest, bar.height)
        const now = (await b.getAttribute('class'))!.includes('now')
        expect(await cssOf(b.locator('i'), 'background-color')).toBe(await tok(page, now ? 'spend-text' : 'spend-mute'))
      }
      expect(Math.round(tallest)).toBe(56)
    })
  }

  test('(c10) 현황\'s KPI signs stand apart from the names: bold, in the label ink, in a slot of their own', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    await page.locator('[data-kpi="inc"]').waitFor()
    const xs: number[] = []
    for (const [k, op, name] of [['inc', '', '들어옴'], ['send', '−', '보냄'], ['out', '−', '빠짐'], ['rest', '=', '여유']] as const) {
      const sign = page.locator(`[data-kpi="${k}"] .op`)
      await expect(sign).toHaveText(op)
      await expect(sign).toHaveAttribute('aria-hidden', 'true')
      expect(await cssOf(sign, 'font-weight')).toBe('800')
      expect(await cssOf(sign, 'color')).toBe(await tok(page, 'text-2'))
      const small = page.locator(`[data-kpi="${k}"] .kt > small`).first()
      await expect(small).toHaveText(`${op}${name}`)
      xs.push(Math.round((await sign.boundingBox())!.width))
    }
    expect(Math.min(...xs), 'every sign keeps its 10px slot').toBeGreaterThanOrEqual(10)
  })


  test('(rc2-6b) with a pay basis \'지금\' and \'이번 달로\' are the month the page opens on, not the calendar month', async ({ page, request }) => {
    const origin = new URL(test.info().project.use.baseURL!).origin
    const s0 = (await (await request.get('/api/state')).json()).settings as Record<string, unknown>
    const day = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', day: 'numeric' }).format(new Date()))
    const ymNow = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7)
    try {
      // the pay day on or before today: today is in the period named for the next month
      expect((await request.put('/api/settings', { data: { ...s0, monthBasis: 'pay', payDay: Math.min(day, 28), payShift: 'none' }, headers: { origin } })).status()).toBe(200)
      await page.setViewportSize({ width: 1440, height: 900 })
      for (const path of ['/']) {
        await page.goto(path)
        const trig = page.locator('main .mptrig').first()
        await trig.waitFor()
        const opened = (await trig.getAttribute('data-value'))!
        test.skip(opened === ymNow, 'on this day the pay basis names the month as the calendar does')
        await expect(trig, path).toContainText('· 지금')
        const box = page.locator('main .mpbox').first()
        await box.getByRole('button', { name: '다음 달' }).click()
        await expect(trig).not.toContainText('지금')
        await box.getByRole('button', { name: '이번 달로' }).click()
        await expect(trig).toHaveAttribute('data-value', opened)
      }
    } finally {
      expect((await request.put('/api/settings', { data: s0, headers: { origin } })).status()).toBe(200)
    }
  })

  test('(rc2-6b) a share above 0 and under 0.5% reads \'1% 미만\' in the legend and the tooltip, never 0%', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    const tip = page.getByRole('tooltip')
    for (const [path, bar] of [['/', '.hcard']] as const) {
      await page.goto(path)
      await page.locator(`${bar} .klegend`).waitFor()
      for (const pct of await page.locator(`${bar} .klegend .pct`).allTextContents()) expect(pct, path).not.toBe('0%')
      const segs = page.locator(`${bar} .kseg`)
      for (let i = 0; i < (await segs.count()); i++) {
        const label = (await segs.nth(i).getAttribute('aria-label'))!
        expect(label, path).not.toMatch(/ · 0%/)
        expect(label, path).toMatch(/ · (\d+%|1% 미만)/)
      }
      await segs.first().hover()
      await expect(tip).toContainText(/ · (\d+%|1% 미만)/)
      await page.mouse.move(0, 0)
    }
  })


  test('(rc2-6c, rc2-6f) 현황\'s head at 1519 and 1440 with a 30-character phase name: one row, nothing in the head or below it moves, a cut name is whole in the tooltip', async ({ page, request }) => {
    const origin = new URL(test.info().project.use.baseURL!).origin
    type Ph = { id: string; label: string; name: string; from: string; to: string | null; amounts: Record<string, number>; note?: string | null }
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    const chip = page.locator('.hcard .phase')
    await chip.waitFor()
    const phases = (await (await request.get('/api/state')).json()).phases as Ph[]
    const chipText = ((await chip.textContent()) ?? '').trim()
    const shown = phases.find((p) => chipText.endsWith(p.name))
    test.skip(!shown, 'no phase this month on this seed')
    const LONG = 'E2E 아주 긴 구간 이름 가나다라마바사 ABCDEFG'
    expect(LONG.length).toBe(30)
    const put = (name: string) => request.put(`/api/phases/${shown!.id}`, { data: { label: shown!.label, name, from: shown!.from, to: shown!.to, amounts: shown!.amounts, note: shown!.note ?? '' }, headers: { origin } })
    // the head's items and what is under it: the period line, the KPIs, the bar and the tabs (A-84)
    const where = () => page.locator('.hph h1, .hph .mpbox, .hph .mpbox button, .hph .ph-a button, .hsub, [data-kpi], .hcard .kbar, .home [role="tab"]').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)}` }))
    try {
      for (const w of [1519, 1440]) {
        await page.setViewportSize({ width: w, height: 900 })
        await page.goto('/')
        await chip.waitFor()
        // measure with the web font in place (a fallback font gives other widths)
        await page.evaluate(() => document.fonts.ready)
        const before = await where()
        expect((await put(LONG)).status()).toBe(200)
        await page.reload()
        await expect(chip).toContainText(LONG)
        await page.evaluate(() => document.fonts.ready)
        expect(await where(), `${w}: with a long name nothing moves`).toEqual(before)
        // one line: a name wider than its slot ends in …, the whole name in the drawn tooltip
        expect(Math.round((await chip.boundingBox())!.height), `${w}: one line`).toBe(30)
        if (await chip.evaluate((e) => e.scrollWidth > e.clientWidth)) {
          await chip.hover()
          await expect(page.getByRole('tooltip')).toContainText(LONG)
        }
        // hovering and choosing a number move nothing either
        await chip.hover()
        await page.locator('[data-kpi="rest"] .kpov').click()
        expect(await where(), `${w}: hover and a chosen number`).toEqual(before)
        expect((await put(shown!.name)).status()).toBe(200)
      }
    } finally {
      await put(shown!.name)
    }
  })

  test('(rc2-6e) 현황\'s phone head: a 30-character phase name and a month change move neither CSV nor 기록 추가; a cut name is whole in the tooltip', async ({ page, request }) => {
    const origin = new URL(test.info().project.use.baseURL!).origin
    type Ph = { id: string; label: string; name: string; from: string; to: string | null; amounts: Record<string, number>; note?: string | null }
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    const chip = page.locator('.hcard .phase')
    await chip.waitFor()
    const chipText = ((await chip.textContent()) ?? '').trim()
    const phases = (await (await request.get('/api/state')).json()).phases as Ph[]
    const shown = phases.find((p) => chipText.endsWith(p.name))
    test.skip(!shown, 'no phase this month on this seed')
    const LONG = 'E2E 아주 긴 구간 이름 가나다라마바사 ABCDEFG'
    const put = (name: string) => request.put(`/api/phases/${shown!.id}`, { data: { label: shown!.label, name, from: shown!.from, to: shown!.to, amounts: shown!.amounts, note: shown!.note ?? '' }, headers: { origin } })
    const where = () => page.locator('.hph .ph-a button, .hph .mpbox').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)}` }))
    const chipAt = async () => { const b = (await chip.boundingBox())!; return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)] }
    try {
      await page.evaluate(() => document.fonts.ready)
      const before = await where()
      const chip0 = await chipAt()
      expect((await put(LONG)).status()).toBe(200)
      await page.reload()
      await expect(chip).toHaveText(new RegExp(`${LONG}$`))
      await page.evaluate(() => document.fonts.ready)
      expect(await where(), 'a long name moves no button').toEqual(before)
      expect(await chipAt(), 'the chip keeps its slot').toEqual(chip0)
      if (await chip.evaluate((e) => e.scrollWidth > e.clientWidth)) {
        await chip.hover()
        await expect(page.getByRole('tooltip')).toContainText(LONG)
      }
      // a month change (to a month before every phase: '구간 밖') moves nothing either
      await page.locator('.hph .mpbox').getByRole('button', { name: '이전 달' }).click()
      expect(await where(), 'a month change moves no button').toEqual(before)
      expect(await chipAt(), 'the chip keeps its slot').toEqual(chip0)
    } finally {
      await put(shown!.name)
    }
  })

  // spec 020 R-5: 수입's month is the head card's month field now (was the shell bar's ‹ › and the phone's own bar)
  test('(rc2-6e) 수입\'s month head: the month field\'s steps (calendar and pay basis, every month of a year; on a phone with a 30-character phase name) never move', async ({ page, request }) => {
    const origin = new URL(test.info().project.use.baseURL!).origin
    type Ph = { id: string; label: string; name: string; from: string; to: string | null; amounts: Record<string, number>; note?: string | null }
    const st = await (await request.get('/api/state')).json()
    const s0 = st.settings as Record<string, unknown>
    const phases = st.phases as Ph[]
    const xy = (sel: string) => page.locator(sel).evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)}` }))
    const LONG = 'E2E 아주 긴 구간 이름 가나다라마바사 ABCDEFG'
    const put = (p: Ph, name: string) => request.put(`/api/phases/${p.id}`, { data: { label: p.label, name, from: p.from, to: p.to, amounts: p.amounts, note: p.note ?? '' }, headers: { origin } })
    try {
      for (const basis of ['calendar', 'pay'] as const) {
        if (basis === 'pay') expect((await request.put('/api/settings', { data: { ...s0, monthBasis: 'pay', payDay: 25, payShift: 'none' }, headers: { origin } })).status()).toBe(200)
        // desktop: the month field's ‹ › (and the period beside the phase chip with a pay basis)
        await page.setViewportSize({ width: 1440, height: 900 })
        await page.goto('/income')
        await page.locator('.phead .mpbox').waitFor()
        await page.evaluate(() => document.fonts.ready)
        const at0 = await xy('.phead .mpbox button')
        for (let i = 0; i < 13; i++) {
          await page.locator('.phead .mpbox').getByRole('button', { name: '다음 달' }).click()
          expect(await xy('.phead .mpbox button'), `${basis}: step ${i + 1}`).toEqual(at0)
        }
      }
      // phone: the same field, a long phase name on every phase
      await page.setViewportSize({ width: 390, height: 844 })
      await page.goto('/income')
      await page.locator('.phead .mpbox').waitFor()
      await page.evaluate(() => document.fonts.ready)
      const p0 = await xy('.phead .mpbox button')
      for (const p of phases) expect((await put(p, LONG)).status()).toBe(200)
      await page.reload()
      await page.locator('.phead .mpbox').waitFor()
      await page.evaluate(() => document.fonts.ready)
      expect(await xy('.phead .mpbox button'), 'phone: a long phase name').toEqual(p0)
      for (let i = 0; i < 3; i++) {
        await page.locator('.phead .mpbox').getByRole('button', { name: '다음 달' }).click()
        expect(await xy('.phead .mpbox button'), `phone: step ${i + 1}`).toEqual(p0)
      }
    } finally {
      for (const p of phases) await put(p, p.name)
      await request.put('/api/settings', { data: s0, headers: { origin } })
    }
  })

  test('(rc2-6f) every share text reads \'1% 미만\' under 0.5%, never 0%: 현황\'s transfer rows', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    const rows = page.locator('.home .sbar small')
    await rows.first().waitFor()
    for (const r of await rows.allTextContents()) {
      expect(r).toMatch(/^(\d+%|1% 미만) · /)
      expect(r.startsWith('0%') && !r.startsWith('0% ·'), r).toBe(false)
    }
  })

  // rc2-6g (A-86, A-87): the desktop heads have two fixed rows. Every width × basis × state: the head's controls never
  // overlap, the chip is at least 140px and its name whole or … with the whole name in the drawn tooltip, and the
  // buttons, KPIs, bar and the map / tabs keep their place.
  for (const pageName of ['home'] as ('flow' | 'home')[]) { // 자금 흐름's head is in flow.spec.ts (spec 021)
    test(`(rc2-6g) ${pageName === 'flow' ? '돈의 흐름' : '현황'}'s desktop head: two fixed rows at 1440, 1519 and 1440 with a 360px sidebar, calendar and pay basis, a 30-character name, a month change${pageName === 'flow' ? ' and the 임시 pill' : ''}`, async ({ page, request }) => {
      test.setTimeout(240_000)
      const origin = new URL(test.info().project.use.baseURL!).origin
      type Ph = { id: string; label: string; name: string; from: string; to: string | null; amounts: Record<string, number>; note?: string | null }
      const st = await (await request.get('/api/state')).json()
      const s0 = st.settings as Record<string, unknown>
      const phases = st.phases as Ph[]
      const LONG = 'E2E 아주 긴 구간 이름 가나다라마바사 ABCDEFG'
      const put = (p: Ph, name: string) => request.put(`/api/phases/${p.id}`, { data: { label: p.label, name, from: p.from, to: p.to, amounts: p.amounts, note: p.note ?? '' }, headers: { origin } })
      const F = pageName === 'flow'
      const path = F ? '/flow' : '/'
      const chipSel = F ? '.fh .pchip' : '.hcard .phase'
      const headSels = F ? ['.fh h1', '.fh .mpbox', '.fh .fh-b button', '.fh .pchip', '[data-testid="pay-temp"]', '.fh [data-testid="month-period"]'] : ['.hph h1', '.hph .mpbox', '.hph .ph-a button', '.hcard .phase']
      const fixedSel = F ? '.fh .fh-b button, [data-testid^="kpi-"], [data-testid="flow-bar"], .dcanvas' : '.hph .ph-a button, [data-kpi], .hcard .kbar, .home [role="tab"]'
      const ready = async () => { await page.locator(F ? '.dcanvas [data-node="pay"]' : '[data-kpi="inc"]').waitFor(); await page.evaluate(() => document.fonts.ready) }
      // the tabs' counts change with the month (a tab's width follows its count), so the tabs are compared by their row's top
      const fixed = () => page.locator(fixedSel).evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return e.getAttribute('role') === 'tab' ? `tab@${Math.round(r.y + scrollY)}` : `${Math.round(r.x)},${Math.round(r.y + scrollY)},${Math.round(r.width)}` }))
      const check = async (what: string) => {
        // (a) no two head controls overlap
        const boxes = await page.evaluate((sels) => sels.flatMap((sel) => [...document.querySelectorAll<HTMLElement>(sel)].filter((e) => e.offsetParent).map((e) => { const r = e.getBoundingClientRect(); return { sel, l: r.left, t: r.top, r: r.right, b: r.bottom } })), headSels)
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i]!, b = boxes[j]!
          const ix = Math.min(a.r, b.r) - Math.max(a.l, b.l), iy = Math.min(a.b, b.b) - Math.max(a.t, b.t)
          expect(ix > 0.5 && iy > 0.5, `${what}: ${a.sel} overlaps ${b.sel}`).toBe(false)
        }
        // (b) the chip: at least 140px, its text whole or … with the whole name in the tooltip
        const chip = page.locator(chipSel)
        expect(Math.round((await chip.boundingBox())!.width), `${what}: chip width`).toBeGreaterThanOrEqual(140)
        if (await chip.evaluate((e) => e.scrollWidth > e.clientWidth)) {
          expect(await chip.evaluate((e) => getComputedStyle(e).textOverflow), `${what}: a cut name ends in …`).toBe('ellipsis')
          await chip.hover()
          await expect(page.getByRole('tooltip'), `${what}: the whole name in the tooltip`).toContainText(((await chip.textContent()) ?? '').trim())
          await page.mouse.move(0, 0)
        }
      }
      try {
        for (const [w, wide] of [[1440, false], [1519, false], [1440, true]] as const) {
          for (const basis of ['calendar', 'pay'] as const) {
            const what = `${w}${wide ? '+360' : ''} ${basis}`
            for (const p of phases) await put(p, p.name)
            expect((await request.put('/api/settings', { data: basis === 'pay' ? { ...s0, monthBasis: 'pay', payDay: 25, payShift: 'none' } : s0, headers: { origin } })).status()).toBe(200)
            await page.setViewportSize({ width: w, height: 900 })
            await page.goto(path)
            await page.evaluate((v) => { try { if (v) localStorage.setItem('allot.side.width', '360'); else localStorage.removeItem('allot.side.width') } catch { /* blocked */ } }, wide)
            await page.reload()
            await ready()
            await check(`${what} short name`)
            const at0 = await fixed()
            for (const p of phases) expect((await put(p, LONG)).status()).toBe(200)
            await page.reload()
            await ready()
            await check(`${what} long name`)
            expect(await fixed(), `${what}: a long name`).toEqual(at0)
            await page.locator(F ? '.fh .mpbox' : '.hph .mpbox').getByRole('button', { name: '다음 달' }).click()
            await page.evaluate(() => document.fonts.ready)
            await check(`${what} next month`)
            expect(await fixed(), `${what}: a month change`).toEqual(at0)
            if (F) {
              await page.reload()
              await ready()
              const pb = await payBox(page)
              await pb.getByRole('button', { name: '실수령 수정' }).click()
              await sheet(page, '실수령 시뮬레이션').getByLabel('시뮬레이션 실수령').fill('9999000')
              await sheet(page, '실수령 시뮬레이션').getByRole('button', { name: '적용' }).click()
              await expect(page.getByTestId('pay-temp')).toBeVisible()
              await page.locator('aside').getByRole('button', { name: '닫기' }).first().click().catch(() => {})
              await page.mouse.move(0, 0)
              await check(`${what} 임시 pill`)
              expect(await fixed(), `${what}: the 임시 pill`).toEqual(at0)
            }
          }
        }
      } finally {
        for (const p of phases) await put(p, p.name)
        await request.put('/api/settings', { data: s0, headers: { origin } })
        await page.evaluate(() => { try { localStorage.removeItem('allot.side.width') } catch { /* blocked */ } })
      }
    })
  }
})
// rc2-10 (the leftover list after W-18): controls that must not move, heads that must not cut.
test.describe('rc2-10', () => {
  test('(6) 현황\'s tabs: a count badge has a fixed slot — every badge of one or two figures is as wide, and the tabs stay put across months', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    const tabs = page.getByRole('tablist').first().getByRole('tab')
    await expect(tabs).toHaveCount(4)
    const boxes = () => tabs.evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return `${Math.round(r.x)},${Math.round(r.width)}` }))
    const badges = () => page.getByRole('tablist').first().locator('.cnt').evaluateAll((els) => els.map((e) => ({ text: (e.textContent ?? '').trim(), w: Math.round(e.getBoundingClientRect().width * 10) / 10 })))
    const at0 = await boxes()
    for (let i = 0; i < 4; i++) {
      const b = await badges()
      const small = b.filter((x) => x.text.length <= 2)
      for (const x of small) expect(x.w, `badge '${x.text}' vs '${small[0]!.text}'`).toBe(small[0]!.w)
      expect(await boxes(), `month step ${i}`).toEqual(at0)
      await page.locator('.hph .mpbox').getByRole('button', { name: '다음 달' }).click()
      await page.locator('[data-kpi="inc"]').waitFor()
    }
  })

  // under 560px of head (a phone, or a desktop window narrow enough that the page's card is below 560px)
  for (const pageName of ['home'] as ('flow' | 'home')[]) { // 자금 흐름's head is in flow.spec.ts (spec 021)
    test(`(8) ${pageName === 'flow' ? '돈의 흐름' : '현황'}'s head under 560px: no two controls overlap, nothing is cut, nothing leaves the head (also with a long phase name and the pay basis)`, async ({ page, request }) => {
      test.setTimeout(180_000)
      const origin = new URL(test.info().project.use.baseURL!).origin
      type Ph = { id: string; label: string; name: string; from: string; to: string | null; amounts: Record<string, number>; note?: string | null }
      const st = await (await request.get('/api/state')).json()
      const s0 = st.settings as Record<string, unknown>
      const phases = st.phases as Ph[]
      const LONG = `E2E 아주아주 긴 구간 이름 ${'가나다라마바사아자차카타파하'.repeat(4)} 끝`
      const put = (p: Ph, name: string) => request.put(`/api/phases/${p.id}`, { data: { label: p.label, name, from: p.from, to: p.to, amounts: p.amounts, note: p.note ?? '' }, headers: { origin } })
      expect((await request.put('/api/settings', { data: { ...s0, monthBasis: 'pay', payDay: 25, payShift: 'none' }, headers: { origin } })).status()).toBe(200)
      try {
        const F = pageName === 'flow'
        const head = F ? '.fh' : '.hph'
        const parts = F ? ['.fh h1', '.fh .mpbox', '.fh .mpval > span', '.fh .fh-b button', '.fh .pchip', '.fh [data-testid="month-period"]'] : ['.hph h1', '.hph .mpbox', '.hph .mpval > span', '.hph .ph-a button', '.hph .phase']
        for (const [w, long] of [360, 390, 480, 540, 761, 800].flatMap((x) => [[x, false], [x, true]] as const)) {
          for (const p of phases) expect((await put(p, long ? LONG : p.name)).status()).toBe(200)
          await page.setViewportSize({ width: w, height: 800 })
          await page.goto(F ? '/flow' : '/')
          await page.locator(F ? '[data-node="pay"]' : '[data-kpi="inc"]').first().waitFor()
          await page.evaluate(() => document.fonts.ready)
          const headW = await page.locator(head).evaluate((e) => e.getBoundingClientRect().width)
          if (w >= 761 && headW >= 560) continue // a wide head: the two-row tests above
          const boxes = await page.evaluate((sels) => sels.flatMap((sel) => [...document.querySelectorAll<HTMLElement>(sel)].filter((e) => e.offsetParent).map((e) => {
            const r = e.getBoundingClientRect()
            const cs = getComputedStyle(e)
            return { sel, l: r.left, t: r.top, r: r.right, b: r.bottom, cut: e.scrollWidth > e.clientWidth + 1, ellipsis: cs.textOverflow === 'ellipsis' && !cs.display.includes('flex'), text: (e.textContent ?? '').trim() }
          })), parts)
          const hb = await page.locator(head).evaluate((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, over: e.scrollWidth > e.clientWidth + 1 } })
          expect(hb.over, `${w}: the head scrolls sideways`).toBe(false)
          for (let i = 0; i < boxes.length; i++) {
            const a = boxes[i]!
            expect(a.l >= hb.l - 0.5 && a.r <= hb.r + 0.5, `${w}: ${a.sel} '${a.text}' leaves the head`).toBe(true)
            // a phase chip may end in … (the whole name in its tooltip, the tests above); nothing else is cut
            if (a.sel.endsWith('pchip') || a.sel.endsWith('.phase')) expect(!a.cut || a.ellipsis, `${w}: ${a.sel} cut without …`).toBe(true)
            else expect(a.cut, `${w}${long ? ' long name' : ''}: ${a.sel} '${a.text}' is cut`).toBe(false)
            for (let j = i + 1; j < boxes.length; j++) {
              const b = boxes[j]!
              if (a.sel.endsWith('.mpval > span') || b.sel.endsWith('.mpval > span')) continue // the month's text is inside its field
              const ix = Math.min(a.r, b.r) - Math.max(a.l, b.l), iy = Math.min(a.b, b.b) - Math.max(a.t, b.t)
              expect(ix > 0.5 && iy > 0.5, `${w}: ${a.sel} '${a.text}' overlaps ${b.sel} '${b.text}'`).toBe(false)
            }
          }
        }
      } finally {
        for (const p of phases) await put(p, p.name)
        await request.put('/api/settings', { data: s0, headers: { origin } })
      }
    })
  }
})
