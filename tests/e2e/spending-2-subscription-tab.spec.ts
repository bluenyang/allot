import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

import { choose, fillDate, fld, go, readDate, saveSheet, sheet } from './helpers'
import { MARK, api, type Sub, state, subView, subStatus } from './spending-helpers'

test('(review 3) the 구독 tab keeps its view and filter across a tab switch and Back', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/spend/subs')
  await page.getByRole('tablist').first().waitFor()
  await subView(page, '목록').click()
  await subStatus(page, '전체').click()
  await subView(page, '변경 일정').click()
  await page.getByRole('tablist', { name: '지출 종류' }).getByRole('tab', { name: /^일반/ }).click()
  await expect(page).toHaveURL(/\/spend\/general$/)
  await page.goBack()
  await expect(page).toHaveURL(/\/spend\/subs$/)
  await expect(subView(page, '변경 일정')).toHaveAttribute('aria-selected', 'true')
  await subView(page, '목록').click()
  await expect(subStatus(page, '전체')).toHaveAttribute('aria-pressed', 'true')
})

// review 4: an editor opened on the 구독 tab closes when the tab is left (Back), and the tab's view and filter are kept.
for (const [what, view, open, title] of [
  ['subscription editor', '목록', '구독 추가', '구독 추가'],
  ['plan-change editor', '변경 일정', '플랜 전환 예약', '플랜 전환 예약'],
] as const) {
  test(`(review 4) the ${what} closes when the 구독 tab is left with Back; the view and filter are kept`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/spend/general')
    await page.getByRole('tablist').first().waitFor()
    await page
      .getByRole('tablist', { name: '지출 종류' })
      .getByRole('tab', { name: /^구독/ })
      .click()
    await subView(page, '목록').click()
    await subStatus(page, '전체').click()
    await subView(page, view).click()
    await page.getByRole('main').getByRole('button', { name: open, exact: true }).first().click()
    await expect(sheet(page, title)).toBeVisible()
    await page.goBack()
    await expect(page).toHaveURL(/\/spend\/general$/)
    await expect(sheet(page, title)).toBeHidden()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(
      await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]')),
      'focus is not left in a dialog',
    ).toBe(false)
    await page
      .getByRole('tablist', { name: '지출 종류' })
      .getByRole('tab', { name: /^구독/ })
      .click()
    await expect(subView(page, view)).toHaveAttribute('aria-selected', 'true')
    await subView(page, '목록').click()
    await expect(subStatus(page, '전체')).toHaveAttribute('aria-pressed', 'true')
  })
}

// What the 0.1.4 subscription editor accepted and stored, saved again through the 구독 tab and read back
// from the server and from the editor: USD with VAT, yearly, a memo; 회사 지원; 해지; a plan change with no date.
test.describe('(V-6 preservation) the 구독 tab saves what the 0.1.4 editor saved', () => {
  test.afterEach(async ({ request }) => {
    const s = await state(request)
    for (const c of s.planChanges.filter((x) =>
      s.subscriptions.some((u) => u.id === x.subId && u.name.startsWith(MARK)),
    ))
      await api(request, 'DELETE', `/api/plan-changes/${c.id}`)
    for (const u of s.subscriptions.filter((x) => x.name.startsWith(MARK)))
      await api(request, 'DELETE', `/api/subscriptions/${u.id}`)
    const after = await state(request)
    expect(
      after.subscriptions.filter((x) => x.name.startsWith(MARK)),
      'the test subscriptions are removed',
    ).toHaveLength(0)
    expect(
      after.planChanges.filter((x) => !after.subscriptions.some((u) => u.id === x.subId)),
      'no orphan plan change',
    ).toHaveLength(0)
  })

  async function addSub(
    page: Page,
    name: string,
    step2: (s: ReturnType<typeof sheet>) => Promise<void>,
    step1?: (s: ReturnType<typeof sheet>) => Promise<void>,
  ) {
    await page.getByRole('main').getByRole('button', { name: '구독 추가' }).click()
    const s = sheet(page, '구독 추가')
    await s.getByLabel('서비스 이름').fill(name)
    await step1?.(s)
    await s.getByRole('button', { name: '다음' }).click()
    await step2(s)
    await fillDate(fld(s, '다음 결제일'), '2031-01-15')
    await saveSheet(page, '구독 추가')
  }
  const mine = async (request: APIRequestContext) =>
    Object.fromEntries(
      (await state(request)).subscriptions
        .filter((x) => x.name.startsWith(MARK))
        .map((x) => [x.name.replace(`${MARK}-`, ''), x]),
    )

  test('USD + VAT, yearly, a memo; 회사 지원; 해지; read back from the server and from the editor', async ({
    page,
    request,
  }) => {
    await go(page, 'subs', '목록')
    await addSub(page, `${MARK}-usd`, async (s) => {
      await s.getByRole('button', { name: 'USD', exact: true }).click()
      await s.locator('#e-amount').fill('12.5')
      await s.getByLabel('VAT (%)').fill('10.5')
      await s
        .getByRole('group', { name: '결제 주기' })
        .getByRole('button', { name: '연간' })
        .click()
      // spec 022: the memo field is always shown (no "+ 메모 추가" step)
      await s.getByLabel(/^메모/).fill('연간 메모')
    })
    await addSub(
      page,
      `${MARK}-co`,
      async (s) => {
        await s.locator('#e-amount').fill('9,900')
      },
      async (s) => {
        await s.getByRole('button', { name: '회사 지원', exact: true }).click()
      },
    )
    await addSub(
      page,
      `${MARK}-off`,
      async (s) => {
        await s.locator('#e-amount').fill('5000')
      },
      async (s) => {
        await s.getByRole('button', { name: '해지', exact: true }).click()
      },
    )
    const got = await mine(request)
    expect(got.usd).toMatchObject({
      amount: 12.5,
      currency: 'USD',
      vat: 10.5,
      cycle: 'yearly',
      note: '연간 메모',
    })
    expect(got.co).toMatchObject({ amount: 9900, currency: 'KRW', status: 'company' })
    expect(got.off).toMatchObject({ amount: 5000, status: 'cancelled' })
    // the list on the 구독 tab shows all three, and the editor shows what was saved
    await page.reload()
    await go(page, 'subs', '목록')
    await page.getByRole('button', { name: `${MARK}-usd 수정` }).click()
    const e = sheet(page, '구독 수정')
    await e.getByRole('button', { name: '다음' }).click()
    await expect(e.locator('#e-amount')).toHaveValue('12.5')
    await expect(e.getByLabel('VAT (%)')).toHaveValue('10.5')
    await expect(
      e.getByRole('group', { name: '결제 주기' }).getByRole('button', { name: '연간' }),
    ).toHaveAttribute('aria-pressed', 'true')
    await expect(e.getByLabel(/^메모/)).toHaveValue('연간 메모')
    expect(await readDate(fld(e, '다음 결제일'))).toBe('2031-01-15')
    await e.getByRole('button', { name: '취소', exact: true }).click()
    await expect(e).toBeHidden()
  })

  test('an undated plan change is saved and reads back as 날짜 미정', async ({ page, request }) => {
    const sub = (
      await api(request, 'POST', '/api/subscriptions', {
        name: `${MARK}-chg`,
        category: 'tool',
        plan: 'p',
        amount: 1000,
        currency: 'KRW',
        vat: 0,
        cycle: 'monthly',
        status: 'active',
        nextDate: '2031-01-15',
        path: 'direct',
        verified: false,
      })
    ).json as Sub
    await go(page, 'subs', '변경 일정')
    await page.getByRole('main').getByRole('button', { name: '플랜 전환 예약' }).click()
    const s = sheet(page, '플랜 전환 예약')
    await choose(s.getByLabel('대상 구독'), { label: sub.name })
    await s.getByLabel('날짜 미정').check()
    await s.getByRole('button', { name: '다음' }).click()
    await s.getByLabel('새 금액').fill('2000')
    await saveSheet(page, '플랜 전환 예약')
    const made = (await state(request)).planChanges.filter((c) => c.subId === sub.id)
    expect(made).toHaveLength(1)
    expect(made[0]!.effective).toBeNull()
    expect(made[0]!.to).toEqual({ amount: 2000 })
    await page.reload()
    await go(page, 'subs', '변경 일정')
    await expect(
      page.locator('[data-testid="spchg"]').filter({ hasText: sub.name }).getByText('미반영'),
    ).toBeVisible()
  })
})
