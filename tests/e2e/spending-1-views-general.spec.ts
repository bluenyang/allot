// spec 011 W-4 to W-6 (V-6 shell and preservation part, the 일반 and 할부 tabs, V-7 phone width): the 지출 menu, its three tabs and addresses,
// the month's reflection card, and what the subscription editor of 0.1.4 accepted, saved and read back on
// the 구독 tab. Every spending or subscription made here carries the test mark and is removed by id in `finally`,
// then checked to be gone.

import { expect, test, type Page } from '@playwright/test'

import { choose, go, optionTexts } from './helpers'
import {
  MARK,
  state,
  thisYm,
  cardYm,
  plainPay,
  lump,
  withSpendings,
  digits,
  card,
  col,
  big,
  subView,
  gCards,
  firstWon,
  dd,
  allMonths,
} from './spending-helpers'

/** The amounts written in a row's line (`일반 ₩1, 할부 ₩2`; `구독 통장 이체 ₩1 → ₩2 · …`), in order. */
const lineAmounts = async (page: Page, i: number) =>
  (
    (await col(page, i).locator('[data-testid="nm"] small').innerText()).match(/₩[\d,]+/g) ?? []
  ).map(digits)

test('(S-1, V-6) the 구독 tab keeps the four views and the summary of the old page', async ({
  page,
}) => {
  await go(page, 'subs')
  for (const name of ['목록', '전환 미리보기', '변경 일정', '이체액 계산'])
    await expect(subView(page, name)).toBeVisible()
  await expect(page.getByLabel('구독 요약')).toBeVisible()
  // CSV 내보내기 was 준비 중 until rc.1; since spec 013 S-17 it is a working button (tests/e2e/rc2.spec.ts reads the file);
  // spec 022: the page head's icon button, named by the tab it exports
  await expect(page.getByRole('button', { name: '구독 CSV로 내보내기', exact: true })).toHaveCount(
    1,
  )
  await expect(page.getByRole('button', { name: '구독 CSV로 내보내기', exact: true })).toBeEnabled()
})

test('(S-5) the reflection card: a salary-account one-off comes off the remainder; a subscription-account one-off adds to the transfer', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/spend/general')
  await expect(card(page)).toBeVisible()
  // spec 022 R-4: the card is titled 지출처 (a noun, the user 2026-12-06 and 2026-12-08) and follows the page's month picker (the month title and the ⓘ text went)
  await expect(card(page).getByRole('heading', { level: 2 })).toHaveText('지출처')
  await expect(col(page, 0)).toContainText('여유에서 빠지는 돈')
  await expect(col(page, 1)).toContainText('구독 이체에 더하는 돈')
  await expect(col(page, 2)).toContainText(/\d+월 여유/)
  const out0 = await big(page, 0),
    add0 = await big(page, 1)
  const gen0 = (await lineAmounts(page, 0))[0]!
  await withSpendings(
    request,
    [
      lump(`${MARK}-sal`, 12_340, 'salary'),
      lump(`${MARK}-card`, 4_560, 'card'),
      lump(`${MARK}-subs`, 500_000, 'subs'),
    ],
    async () => {
      await page.reload()
      await expect(card(page)).toBeVisible()
      expect(await big(page, 0), 'remainder line: salary + card lumps').toBe(out0 + 12_340 + 4_560)
      expect((await lineAmounts(page, 0))[0], 'the 일반 share').toBe(gen0 + 12_340 + 4_560)
      expect(await big(page, 1), 'transfer line: the subscription-account lump').toBe(
        add0 + 500_000,
      )
      const t = await lineAmounts(page, 1)
      expect(t).toHaveLength(2)
      expect(
        t[1]! - t[0]!,
        'before → after moves by the amount, up to the rounding unit',
      ).toBeGreaterThanOrEqual(400_000)
      expect(t[1]! - t[0]!).toBeLessThanOrEqual(600_000)
      await expect(col(page, 1)).toContainText(`${MARK}-subs 1건`)
      // the same on the other tabs: the card is above all three
      for (const tab of ['inst', 'subs']) {
        await page.goto(`/spend/${tab}`)
        await expect(card(page)).toBeVisible()
      }
    },
  )
})

test('(S-5) a negative remainder says 모자라요, keeps other amounts, and links to the pay split; without the spending the month is as before', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/spend/general')
  await expect(card(page)).toBeVisible()
  const rem0 = await big(page, 2) // the month without our spending (it may already be short on a used test account)
  await withSpendings(request, [lump(`${MARK}-over`, 900_000_000, 'salary')], async () => {
    await page.reload()
    const rem = col(page, 2)
    await expect(rem.locator('[data-testid="am"] b')).toContainText('−₩')
    expect(await big(page, 2)).toBe(rem0 - 900_000_000)
    await expect(card(page).getByText('모자라요', { exact: true })).toBeVisible()
    // the sentence is the card's ? help now (the app's one drawn bubble, on hover)
    const help = card(page).getByRole('button', { name: '도움말', exact: true })
    await expect(async () => {
      await help.hover()
      await expect(page.getByRole('tooltip')).toContainText('다른 금액은 자동으로 바꾸지 않아요', {
        timeout: 500,
      })
    }).toPass()
    // spec 022: the link goes to 자금 흐름 (월급 분배's address since spec 019) on the page's month
    const link = card(page).getByRole('link', { name: '흐름 열기' })
    await expect(link).toHaveAttribute('href', `/flow?ym=${thisYm()}`)
    await link.click()
    await expect(page).toHaveURL(/\/flow\?ym=\d{4}-\d{2}$/)
  })
  // gone again (after a reload: the page's data is the server's): the remainder is what it was
  await page.goto('/spend/general')
  await page.reload()
  expect(await big(page, 2)).toBe(rem0)
})

test('(S-5) two subscription-account spendings with the same name count as two items', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await withSpendings(
    request,
    [lump(`${MARK}-dup`, 11_000, 'subs'), lump(`${MARK}-dup`, 22_000, 'subs')],
    async () => {
      await page.goto('/spend/general')
      await page.reload()
      await expect(col(page, 1)).toContainText(`${MARK}-dup 외 1건`)
    },
  )
})

// ---------- the 일반 tab (W-5, S-6, S-7) ----------
const kstDay = (plus = 0) => {
  const d = new Date(
    `${new Date().toLocaleString('sv', { timeZone: 'Asia/Seoul' }).slice(0, 10)}T00:00:00Z`,
  )
  d.setUTCDate(d.getUTCDate() + plus)
  return d.toISOString().slice(0, 10)
}
interface G {
  key: string
  cat: string
  bought: string
  amount: number
  currency?: 'KRW' | 'USD'
  payBy: 'card' | 'salary' | 'subs'
  date: string
  krw: number
  state?: 'left' | 'paid'
  cancelled?: boolean
  note?: string
  suffix?: string
}
const gBody = (name: string, g: G) => ({
  name,
  note: g.note ?? '',
  category: g.cat,
  bought: g.bought,
  amount: g.amount,
  currency: g.currency ?? 'KRW',
  fxRate: g.currency === 'USD' ? 1380 : null,
  fxBuffer: g.currency === 'USD' ? 3 : null,
  how: 'lump',
  payBy: g.payBy,
  count: 1,
  fee: 0,
  interval: null,
  cancelled: g.cancelled ?? false,
  rounds: [{ no: 1, date: g.date, amount: g.krw, state: g.state ?? 'left', edited: false }],
})
const mdOf = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
const monthOf = (d: string) => `${Number(d.slice(5, 7))}월`
const GCAT = `${MARK}-cat`
/** Five lump spendings: a card billed later (bought before today), a card bought after today, a paid salary one, a subscription-account USD one, a cancelled one. */
const gSet = (): Record<string, G> => ({
  bill: {
    key: 'bill',
    cat: GCAT,
    bought: kstDay(-3),
    amount: 159_000,
    payBy: 'card',
    date: kstDay(20),
    krw: 159_000,
    note: 'bill-note',
    suffix: `-${'가나다라마바사'.repeat(6)}`,
  },
  plan: {
    key: 'plan',
    cat: '생활',
    bought: kstDay(3),
    amount: 248_000,
    payBy: 'card',
    date: kstDay(30),
    krw: 248_000,
  },
  paid: {
    key: 'paid',
    cat: '경조사',
    bought: kstDay(-1),
    amount: 100_000,
    payBy: 'salary',
    date: kstDay(-1),
    krw: 100_000,
    state: 'paid',
  },
  usd: {
    key: 'usd',
    cat: '도구',
    bought: kstDay(0),
    amount: 49.5,
    currency: 'USD',
    payBy: 'subs',
    date: kstDay(0),
    krw: 70_000,
  },
  off: {
    key: 'off',
    cat: '여가',
    bought: kstDay(-10),
    amount: 132_000,
    payBy: 'salary',
    date: kstDay(-10),
    krw: 132_000,
    cancelled: true,
  },
})
// spec 022 R-4: the 일반 table is .sptbl (날짜 · 이름 · 예상 · 실제 · 반영 · 상태 · 수정); the three summary cards are .spkp .spk
// (head: title and "N건", then the amount); the list shows the picked month unless 보는 달 is 전체
const gRow = (page: Page, name: string) =>
  page.locator('table[data-testid="sptbl"] tbody tr', { hasText: name })
const readK = async (page: Page) => {
  const k = async (i: number) => [
    firstWon(await gCards(page).nth(i).locator('[data-testid="spkv"]').innerText()),
    digits(
      await gCards(page).nth(i).locator('[data-testid="sch"] [data-testid="hint"]').innerText(),
    ),
  ]
  const [[k1, k1n], [k2, k2n], [k3, k3n]] = [await k(0), await k(1), await k(2)]
  return { k1: k1!, k1n: k1n!, k2: k2!, k2n: k2n!, k3: k3!, k3n: k3n! }
}
const segCounts = async (page: Page, labels: string[]) =>
  Promise.all(
    labels.map(async (l) =>
      digits(
        await page
          .getByRole('group', { name: '상태로 거르기' })
          .getByRole('button', { name: new RegExp(`^${l}`) })
          .innerText(),
      ),
    ),
  )

test('(S-6, S-7) the 일반 tab: rows, states, 반영 text, filters, counts and the three cards come from the saved spendings', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const set = gSet()
  const names = Object.fromEntries(
    Object.values(set).map((g) => [g.key, `${MARK}-g${g.key}${g.suffix ?? ''}`]),
  )
  const bodies = Object.values(set).map((g) => gBody(names[g.key]!, g))
  const ym = thisYm()
  await page.goto('/spend/general')
  await expect(gCards(page)).toHaveCount(3)
  await allMonths(page)
  const k0 = await readK(page)
  const labels = ['전체', '예정', '냄', '취소']
  const c0 = await segCounts(page, labels)
  const s0 = (await state(request)).settings
  const billingDay = s0.billingDay
  expect(plainPay(s0), 'calendar months and no weekend rule on the pay day').toBe(true)
  // the month that counts a spending (spec 018 S-5): a card bill with the pay day before it, the others by their date;
  // a card bill counted in another month than its date's says which month's allocation pays it
  const counted = (g: G) => (g.payBy === 'card' ? cardYm(g.date, s0.payDay) : g.date.slice(0, 7))
  const billed = (g: G) =>
    `${mdOf(g.date)} 청구 · ${counted(g) === g.date.slice(0, 7) ? '여유에서' : `${monthOf(counted(g))} 분배에서 냄`}`
  await withSpendings(request, bodies as unknown as ReturnType<typeof lump>[], async () => {
    await page.reload()
    await expect(gCards(page)).toHaveCount(3)
    await allMonths(page)
    // sorted by payment date (the date it was bought: 결제일); the rows carry their state, their month and the reason, their amounts
    const order = await page
      .locator('table[data-testid="sptbl"] tbody tr')
      .evaluateAll(
        (trs, m) =>
          trs
            .map((t) => t.querySelector('b[data-testid="spnm"]')?.textContent ?? '')
            .filter((x) => x.startsWith(m)),
        `${MARK}-g`,
      )
    expect(order, 'by payment date').toEqual(
      ['off', 'bill', 'paid', 'usd', 'plan'].map((k) => names[k]),
    )
    // spec 022 columns: 0 날짜 · 1 이름 (분류 · 결제 수단 · 메모 under it) · 2 예상 (원화, a foreign amount under it) · 3 실제 · 4 반영 · 5 상태
    const cells = async (k: string) =>
      (await gRow(page, names[k]!).locator('td').allInnerTexts()).map((x) =>
        x.replace(/\s+/g, ' ').trim(),
      )
    const bill = await cells('bill')
    expect(bill[0]).toBe(set.bill!.bought)
    expect(bill[1]).toContain('bill-note')
    expect(bill[1]).toContain(`${GCAT} · 카드 · 일시불`)
    expect(digits(bill[2]!)).toBe(159_000)
    expect(bill[2], 'a KRW spending has no foreign amount').not.toContain('KRW')
    expect(bill[3]).toBe('—')
    expect(bill[4]).toContain(monthOf(counted(set.bill!)))
    expect(bill[4]).toContain(billed(set.bill!))
    expect(bill[5]).toContain('청구 예정')
    const plan = await cells('plan')
    expect(plan[5], 'a card bought after today is only planned').toMatch(/예정$/)
    expect(plan[5]).not.toContain('청구 예정')
    expect(plan[4]).toContain(monthOf(counted(set.plan!)))
    expect(plan[4]).toContain(billed(set.plan!))
    const paid = await cells('paid')
    expect(paid[1]).toContain('경조사 · 급여 통장')
    expect(paid[4]).toContain(monthOf(set.paid!.date))
    expect(paid[4]).toContain('여유에서')
    // 냄: the round counts as confirmed at its amount (spec 022: the kit's mark 확인됨, the amount in 실제)
    expect(paid[5]).toBe('확인됨')
    expect(digits(paid[3]!)).toBe(100_000)
    const usd = await cells('usd')
    expect(usd[2]).toContain('USD 49.50')
    expect(digits(usd[2]!.split('USD')[0]!)).toBe(70_000)
    expect(usd[1]).toContain('도구 · 구독 통장')
    expect(usd[4]).toContain('구독 이체에')
    expect(usd[5]).toMatch(/예정$/)
    const off = await cells('off')
    expect(off[4]).toContain('반영 안 함')
    expect(off[4]).toMatch(/—/)
    expect(off[5]).toBe('취소')
    // the filters: counts move by what was added; a pick shows only its rows
    const c1 = await segCounts(page, labels)
    expect(
      c1.map((n, i) => n - c0[i]!),
      '전체 · 예정 · 냄 · 취소',
    ).toEqual([5, 3, 1, 1])
    const seg = page.getByRole('group', { name: '상태로 거르기' })
    const mine = (k: string) => gRow(page, names[k]!)
    await seg.getByRole('button', { name: /^예정/ }).click()
    await expect(mine('bill')).toBeVisible()
    await expect(mine('plan')).toBeVisible()
    await expect(mine('usd')).toBeVisible()
    await expect(mine('paid')).toHaveCount(0)
    await expect(mine('off')).toHaveCount(0)
    await seg.getByRole('button', { name: /^냄/ }).click()
    await expect(mine('paid')).toBeVisible()
    await expect(mine('bill')).toHaveCount(0)
    await seg.getByRole('button', { name: /^취소/ }).click()
    await expect(mine('off')).toBeVisible()
    await expect(mine('paid')).toHaveCount(0)
    await seg.getByRole('button', { name: /^전체/ }).click()
    await choose(dd(page, '결제 수단'), { label: '구독 통장' })
    await expect(mine('usd')).toBeVisible()
    await expect(mine('bill')).toHaveCount(0)
    await expect(mine('paid')).toHaveCount(0)
    await choose(dd(page, '결제 수단'), { label: '카드' })
    await expect(mine('bill')).toBeVisible()
    await expect(mine('plan')).toBeVisible()
    await expect(mine('usd')).toHaveCount(0)
    await choose(dd(page, '결제 수단'), { label: '결제 수단 전체' })
    // the category list holds the categories that occur; one pick leaves that category's rows, and the count line follows
    expect(await optionTexts(dd(page, '분류'))).toEqual(
      expect.arrayContaining(['분류 전체', GCAT, '경조사', '도구', '여가']),
    )
    await choose(dd(page, '분류'), { label: GCAT })
    await expect(mine('bill')).toBeVisible()
    await expect(mine('plan')).toHaveCount(0)
    await expect(page.getByText(/^1건 · 결제일 순$/)).toBeVisible()
    // nothing left for the pick: the empty state of the canvas
    await seg.getByRole('button', { name: /^취소/ }).click()
    await expect(page.getByText('이 상태의 지출이 없어요')).toBeVisible()
    await expect(page.getByText(/^0건 · 결제일 순$/)).toBeVisible()
    await seg.getByRole('button', { name: /^전체/ }).click()
    await choose(dd(page, '분류'), { label: '분류 전체' })
    // the cards: each moves by what the saved spendings put on it (the month that counts the round decides)
    const k1 = await readK(page)
    const inMonth = Object.values(set).filter((g) => !g.cancelled && counted(g) === ym)
    const later = Object.values(set).filter(
      (g) => !g.cancelled && g.state !== 'paid' && counted(g) > ym,
    )
    const sum = (l: G[]) => l.reduce((a, g) => a + g.krw, 0)
    expect(k1.k1 - k0.k1, 'this month').toBe(sum(inMonth))
    expect(k1.k1n - k0.k1n).toBe(inMonth.length)
    expect(k1.k2 - k0.k2, 'upcoming: not paid, a later month').toBe(sum(later))
    expect(k1.k2n - k0.k2n).toBe(later.length)
    expect(k1.k3 - k0.k3, 'by method: all but the cancelled').toBe(
      sum(Object.values(set).filter((g) => !g.cancelled)),
    )
    expect(k1.k3n - k0.k3n).toBe(4)
    await expect(gCards(page).nth(2)).toContainText('취소 제외')
    await expect(gCards(page).nth(2).getByRole('group')).toHaveAttribute('aria-label', /^카드 ₩/)
    // the edit button opens the editor (W-7)
    await expect(page.getByRole('button', { name: `${names.bill} 수정` })).toBeEnabled()
    // the note names the billing day and the 할부 tab: now the ? help of the tab note (2026-12-06), the app's drawn bubble
    const noteHelp = page
      .getByText(/^\d+월 일반 지출/)
      .first()
      .getByRole('button', { name: '도움말', exact: true })
    await expect(async () => {
      await noteHelp.hover()
      await expect(page.getByRole('tooltip')).toContainText(
        `카드는 청구일(매달 ${billingDay}일) 바로 앞 월급의 달이에요`,
        { timeout: 500 },
      )
    }).toPass()
    await expect(page.getByRole('tooltip')).toContainText('할부에 들어가요')
    // the link inside the note went with it; the 할부 tab is the way to that tab
    await page.getByRole('tab', { name: /^할부/ }).click()
    await expect(page).toHaveURL(/\/spend\/inst$/)
  })
  await page.goto('/spend/general')
  await page.reload()
  await allMonths(page)
  expect(await readK(page), 'the cards are what they were').toEqual(k0)
})
