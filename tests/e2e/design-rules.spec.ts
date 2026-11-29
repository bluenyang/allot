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
