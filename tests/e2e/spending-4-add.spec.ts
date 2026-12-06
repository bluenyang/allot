import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

import { choose, fillDate, fld, optionTexts, readDate, saveSheet, sheet } from './helpers'
import {
  state,
  cardYm,
  plainPay,
  card,
  big,
  allMonths,
  todayKst,
  listItem,
  EDM,
  byName,
  cleanEd,
  grp,
  next,
  planRows,
  fillBought,
} from './spending-helpers'

type Cfg = {
  billingDay: number
  billingShift: string
  fxRate: number
  fxBuffer: number
  payDay: number
  payShift?: string
  monthBasis?: string
}
const cfg = async (request: APIRequestContext) =>
  ((await state(request)) as unknown as { settings: Cfg }).settings
const stepsOf = (s: ReturnType<typeof sheet>) =>
  s.locator('[data-testid="dialog-steps"] li').filter({ hasText: /\S/ }) // not the lines between steps
const curStep = (s: ReturnType<typeof sheet>) =>
  s.locator('[data-testid="dialog-steps"] li[aria-current="step"]')
async function openAdd(page: Page, tab: 'general' | 'inst') {
  await page.goto(`/spend/${tab}`)
  await expect(card(page)).toBeVisible()
  await page
    .getByRole('button', { name: tab === 'general' ? '지출 추가' : '할부 추가', exact: true })
    .click()
  const s = sheet(page, tab === 'general' ? '지출 추가' : '할부 추가')
  await expect(s).toBeVisible()
  return s
}
const sepDigits = (t: string) => Number(t.replace(/[^\d]/g, ''))

test('(S-2, S-4, W-7) 지출 추가: a card lump sum is billed on the billing day of the next month; the steps, the rounds and the saved values', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const c = await cfg(request)
  const name = `${EDM}-lump`
  try {
    const s = await openAdd(page, 'general')
    await expect(stepsOf(s)).toHaveText([/무엇을 샀나요$/, /내는 방식$/, /회차 확인$/])
    await expect(curStep(s)).toContainText('무엇을 샀나요')
    // a name and an amount are needed to go on, and the editor says which
    await next(s)
    await expect(s.getByRole('alert')).toContainText('내용을 적어 주세요')
    await fillBought(s, name, '159000', '2031-03-10')
    await expect(s.getByRole('radio', { name: '생활' })).toHaveAttribute('aria-checked', 'true')
    await s.getByRole('radio', { name: '가전' }).click()
    await next(s)
    await expect(curStep(s)).toContainText('내는 방식')
    await expect(
      grp(s, '내는 방식').getByRole('button', { name: '일시불', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true')
    await expect(s.locator('#sp-pay')).toContainText(`카드 · 매달 ${c.billingDay}일 청구`)
    const first = await readDate(fld(s, '청구일'))
    expect(first.slice(0, 7), 'the card is billed the month after the purchase').toBe('2031-04')
    if (c.billingShift === 'none')
      expect(first.slice(8)).toBe(String(c.billingDay).padStart(2, '0'))
    await next(s)
    await expect(s.getByTestId('sp-plan')).toContainText('한 번 · ₩159,000')
    await expect(planRows(s)).toHaveCount(1)
    await expect(planRows(s).first()).toContainText(first)
    // the bill of April is paid with the pay day before it (spec 018 S-5): that month's left over takes it
    expect(plainPay(c), 'calendar months and no weekend rule on the pay day').toBe(true)
    await expect(
      s.getByText(
        `${Number(cardYm(first, c.payDay).slice(5, 7))}월 여유에서 빠지고 일반에 들어가요`,
      ),
    ).toBeVisible()
    await expect(curStep(s)).toContainText('회차 확인')
    await expect(s.getByText('저장하면 변경 내역에 남아요')).toBeVisible()
    await saveSheet(page, '지출 추가')
    const got = await byName(request, 'lump')
    expect(got).toMatchObject({
      name,
      category: '가전',
      bought: '2031-03-10',
      amount: 159_000,
      currency: 'KRW',
      fxRate: null,
      how: 'lump',
      payBy: 'card',
      count: 1,
      fee: 0,
      interval: null,
      cancelled: false,
    })
    expect(got.rounds).toEqual([
      { no: 1, date: first, amount: 159_000, state: 'left', edited: false },
    ])
    // it is in the list of the 일반 tab (its month, 2031-04, is not this one: the whole list)
    await allMonths(page)
    await expect(page.getByRole('button', { name: `${name} 수정` })).toBeEnabled()
  } finally {
    await cleanEd(request)
  }
})

test('(S-4, W-7) 할부 추가: a card installment with a fee shows 6 rounds with the odd 20 won on the last, and saves them', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const c = await cfg(request)
  try {
    const s = await openAdd(page, 'inst')
    await fillBought(s, `${EDM}-fee`, '1290000', '2031-03-10')
    await next(s)
    await expect(
      grp(s, '내는 방식').getByRole('button', { name: '카드 할부', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true')
    await expect(
      grp(s, '할부 개월').getByRole('button', { name: '6개월', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true')
    // an installment is always on the card: the method offers the card alone (spec 022: was a disabled select)
    expect(await optionTexts(s.locator('#sp-pay'))).toEqual([`카드 · 매달 ${c.billingDay}일 청구`])
    await expect(s.getByLabel('수수료 합계 (₩)')).toHaveCount(0)
    await grp(s, '이자').getByRole('button', { name: '유이자', exact: true }).click()
    await s.getByLabel('수수료 합계 (₩)').fill('35000')
    await next(s)
    await expect(s.getByTestId('sp-plan')).toContainText('6개월')
    await expect(s.getByTestId('sp-plan')).toContainText('수수료 ₩35,000 포함 ₩1,325,000')
    await expect(s.getByTestId('sp-plan')).toContainText('회당 ₩220,830')
    await expect(planRows(s)).toHaveCount(6)
    await expect(planRows(s).last()).toContainText('₩220,850')
    await expect(s.getByText('끝전 ₩20은 마지막 회차가 받아요.').first()).toBeVisible()
    await expect(
      s.getByText('회차마다 청구일 바로 앞 월급의 달 여유에서 빠지고 할부에 들어가요'),
    ).toBeVisible()
    await saveSheet(page, '할부 추가')
    const got = await byName(request, 'fee')
    expect(got).toMatchObject({
      how: 'installment',
      payBy: 'card',
      count: 6,
      fee: 35_000,
      amount: 1_290_000,
      interval: null,
      fxRate: null,
    })
    expect(got.rounds.map((r) => r.amount)).toEqual([
      220_830, 220_830, 220_830, 220_830, 220_830, 220_850,
    ])
    expect(got.rounds.every((r) => r.state === 'left' && !r.edited)).toBe(true)
    expect(got.rounds[0]!.date.slice(0, 7)).toBe('2031-04')
    if (c.billingShift === 'none')
      expect(got.rounds.map((r) => r.date.slice(8))).toEqual(
        Array(6).fill(String(c.billingDay).padStart(2, '0')),
      )
    await expect(listItem(page, `${EDM}-fee`)).toBeVisible()
  } finally {
    await cleanEd(request)
  }
})

test('(S-4, W-7) 나눠 내기: every 2 weeks from a date, and "날짜 직접 정하기" with one date input per round', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  try {
    // every two weeks, three times, paid from the salary account
    let s = await openAdd(page, 'inst')
    await fillBought(s, `${EDM}-bi`, '900000', '2031-03-10')
    await next(s)
    await grp(s, '내는 방식').getByRole('button', { name: '나눠 내기', exact: true }).click()
    await expect(
      grp(s, '나눠 낼 횟수').getByRole('button', { name: '3회', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true')
    await expect(grp(s, '이자')).toHaveCount(0) // a split payment has no fee
    await choose(s.getByRole('button', { name: /^간격/ }), { label: '2주마다' })
    await choose(s.locator('#sp-pay'), { label: '급여 통장' })
    await expect(fld(s, '1회차 날짜')).toBeVisible()
    await fillDate(fld(s, '1회차 날짜'), '2031-03-10')
    await next(s)
    await expect(s.getByTestId('sp-plan')).toContainText('3회')
    await expect(planRows(s)).toHaveText([
      /2031-03-10.*₩300,000/,
      /2031-03-24.*₩300,000/,
      /2031-04-07.*₩300,000/,
    ])
    await expect(s.getByText('회차마다 그 달 여유에서 빠지고 할부에 들어가요')).toBeVisible()
    await saveSheet(page, '할부 추가')
    const bi = await byName(request, 'bi')
    expect(bi).toMatchObject({
      how: 'split',
      payBy: 'salary',
      count: 3,
      fee: 0,
      interval: 'biweekly',
    })
    expect(bi.rounds.map((r) => [r.date, r.amount])).toEqual([
      ['2031-03-10', 300_000],
      ['2031-03-24', 300_000],
      ['2031-04-07', 300_000],
    ])

    // the user picks the date of each of four rounds; a fee is not asked
    s = await openAdd(page, 'inst')
    await fillBought(s, `${EDM}-cu`, '100000', '2031-03-10')
    await next(s)
    await grp(s, '내는 방식').getByRole('button', { name: '나눠 내기', exact: true }).click()
    await grp(s, '나눠 낼 횟수').getByRole('button', { name: '4회', exact: true }).click()
    await choose(s.getByRole('button', { name: /^간격/ }), { label: '날짜 직접 정하기' })
    await expect(
      s.locator('[data-testid="field"] [data-testid="field-label"]', {
        hasText: /^\d회차 날짜$/,
      }),
    ).toHaveCount(4)
    const picks = ['2031-05-02', '2031-05-20', '2031-07-01', '2031-12-24']
    for (const [i, d] of picks.entries()) await fillDate(fld(s, `${i + 1}회차 날짜`), d)
    await next(s)
    await expect(planRows(s)).toHaveText(picks.map((d) => new RegExp(`${d}.*₩25,000`)))
    await saveSheet(page, '할부 추가')
    const cu = await byName(request, 'cu')
    expect(cu).toMatchObject({ how: 'split', count: 4, interval: 'custom' })
    expect(cu.rounds.map((r) => r.date)).toEqual(picks)
  } finally {
    await cleanEd(request)
  }
})

test('(S-3, V-6, W-7) USD from the subscription account: KRW at the rate with the buffer, kept with its rate; the month card and the transfer move', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const c = await cfg(request)
  const krw = Math.round(49 * c.fxRate * (1 + c.fxBuffer / 100))
  await page.goto('/spend/general')
  await expect(card(page)).toBeVisible()
  const before = await big(page, 1)
  try {
    const s = await openAdd(page, 'general')
    await s.getByTestId('sp-name').fill(`${EDM}-usd`)
    await s.getByRole('button', { name: 'USD', exact: true }).click()
    await s.locator('#sp-amount').fill('49')
    await expect(s.getByTestId('sp-fx')).toContainText(`₩${c.fxRate.toLocaleString('en-US')}`)
    await expect(s.getByTestId('sp-fx')).toContainText(`버퍼 ${c.fxBuffer}%`)
    expect(sepDigits(await s.getByTestId('sp-krw').innerText())).toBe(krw)
    await s.getByRole('radio', { name: '기타 · 직접 입력' }).click()
    await s.getByLabel('분류 직접 입력').fill('교육')
    await next(s)
    await choose(s.locator('#sp-pay'), { label: '구독 통장' })
    await next(s)
    await expect(s.getByTestId('sp-plan')).toContainText(`₩${krw.toLocaleString('en-US')}`)
    await expect(s.getByText(/월 구독 이체에 더해지고 일반에 들어가요/)).toBeVisible()
    await saveSheet(page, '지출 추가')
    const got = await byName(request, 'usd')
    expect(got).toMatchObject({
      currency: 'USD',
      amount: 49,
      fxRate: c.fxRate,
      fxBuffer: c.fxBuffer,
      how: 'lump',
      payBy: 'subs',
      category: '교육',
    })
    expect(got.rounds).toHaveLength(1)
    expect(got.rounds[0]!.amount).toBe(krw)
    // the round is on the day of the purchase (today): this month's card adds it to the subscription transfer
    expect(got.rounds[0]!.date).toBe(todayKst())
    await page.reload()
    await expect(card(page)).toBeVisible()
    expect((await big(page, 1)) - before, 'the subscription transfer gets the KRW amount').toBe(krw)
  } finally {
    await cleanEd(request)
  }
})

test('(spec 013 S-8) 버퍼 사용 can be chosen; it asks for a card with a paying account', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const s = await openAdd(page, 'general')
  await s.getByTestId('sp-name').fill(`${EDM}-buf`)
  await s.locator('#sp-amount').fill('1000')
  await next(s)
  const how = grp(s, '내는 방식')
  const buf = how.getByRole('button', { name: '버퍼 사용', exact: true })
  await expect(buf).toBeEnabled()
  await buf.click()
  await expect(buf).toHaveAttribute('aria-pressed', 'true')
  await expect(s.getByText('채울 개월').first()).toBeVisible()
  await expect(s.getByText('버퍼 사용은 준비 중이에요.')).toHaveCount(0)
  await s.getByRole('button', { name: '취소', exact: true }).click()
  await expect(s).toBeHidden()
})
