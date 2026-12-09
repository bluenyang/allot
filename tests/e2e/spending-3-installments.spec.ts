import { expect, test, type Page } from '@playwright/test'

import { choose, fld, readDate, saveSheet, sheet } from './helpers'
import {
  MARK,
  state,
  thisYm,
  cardYm,
  plainPay,
  withSpendings,
  digits,
  card,
  big,
  dd,
  ymAdd,
  todayKst,
  type R,
  rounds,
  instBody,
  kv,
  listItem,
  openInst,
  seg,
  kcard,
  kval,
} from './spending-helpers'

type Inst = {
  id: string
  name: string
  cancelled: boolean
  rounds: R[]
}
// spec 022 R-4: the 할부 tab is a list of cards (.spi: name, the how/next/method line, the round strip); "회차 보기" opens the
// card's detail in place (.spdet: the numbers as KvTiles, the rounds table, the notes) — before, a list and a detail pane
const instRows = (page: Page) =>
  page.locator('[data-testid="spdet"] [data-testid="sptbl"] tbody tr')
const kvv = async (page: Page, name: string) =>
  digits(await kv(page, name).locator('[data-testid="kv-v"]').innerText())
/** The card's round strip, named "<name> 회차, N회 중 M회 냄" (the list's "M/N회 냄" before). */
const strip = (page: Page, name: string) => listItem(page, name).locator('[data-testid="rcells"]')
const segCount = async (page: Page, name: string) =>
  Number(
    (
      await seg(page)
        .getByRole('button', { name: new RegExp(`^${name}`) })
        .locator('[data-testid="seg-count"]')
        .innerText()
    ).trim(),
  )
/** A round's state (the rounds table's 상태 column). */
const roundSt = (page: Page, re: RegExp) =>
  instRows(page).locator('td:nth-child(5)', { hasText: re })

test('(S-4, S-6, S-7, V-6) the 할부 tab: list, filters, detail numbers, rounds table, KPIs; a round edited, marked paid, an early payoff, a cancel and turning it back on', async ({
  page,
  request,
}) => {
  test.setTimeout(120_000) // one long story: four spendings, three editors, a cancel and a resume
  await page.setViewportSize({ width: 1440, height: 900 })
  const ym = thisYm()
  const nA = `${MARK}-ac`,
    nB = `${MARK}-nb`,
    nC = `${MARK}-dt`,
    nD = `${MARK}-tb`
  await page.goto('/spend/inst')
  await expect(card(page)).toBeVisible()
  await expect(seg(page)).toBeVisible()
  const base = {
    on: await segCount(page, '진행 중'),
    done: await segCount(page, '완료'),
    all: await segCount(page, '전체'),
  }
  const out0 = await big(page, 0)
  const k = [await kval(page, 0), await kval(page, 1), await kval(page, 2)]
  const bodies = [
    // A: card, 6 months with a fee: 1,290,000 + 35,000 → 220,830 × 5, last 220,850; the first round is this month
    instBody(nA, {
      how: 'installment',
      payBy: 'card',
      amount: 1_290_000,
      fee: 35_000,
      count: 6,
      rounds: rounds(ym, 28, [220_830, 220_830, 220_830, 220_830, 220_830, 220_850]),
    }),
    // B: card, 12 months interest free, four rounds paid (the fourth is this month)
    instBody(nB, {
      how: 'installment',
      payBy: 'card',
      amount: 1_899_000,
      count: 12,
      rounds: rounds(ymAdd(ym, -3), 16, Array(12).fill(158_250), 4),
    }),
    // C: split in three, salary account, from next month
    instBody(nC, {
      how: 'split',
      payBy: 'salary',
      amount: 900_000,
      count: 3,
      rounds: rounds(ymAdd(ym, 1), 25, [300_000, 300_000, 300_000]),
    }),
    // D: all paid
    instBody(nD, {
      how: 'installment',
      payBy: 'card',
      amount: 549_000,
      count: 3,
      rounds: rounds(ymAdd(ym, -5), 16, [183_000, 183_000, 183_000], 3),
    }),
  ]
  await withSpendings(request, bodies, async (ids) => {
    await page.reload()
    await expect(seg(page)).toBeVisible()
    // the filter counts: three in progress, one done
    expect(await segCount(page, '진행 중')).toBe(base.on + 3)
    expect(await segCount(page, '완료')).toBe(base.done + 1)
    expect(await segCount(page, '전체')).toBe(base.all + 4)
    // the month card: A round 1 (the 28th) + a round of B — round 5 (next month's 16th, paid with this month's pay; round 4
    // of the 16th is last month's by the same rule, the same amount)
    expect(await big(page, 0), 'the month card: A round 1 + a round of B').toBe(
      out0 + 220_830 + 158_250,
    )
    // the three cards: left to pay, this month's rounds, fees
    expect(await kval(page, 0)).toBe(k[0]! + 1_325_000 + 1_266_000 + 900_000)
    expect(await kval(page, 1)).toBe(k[1]! + 220_830 + 158_250)
    expect(await kval(page, 2)).toBe(k[2]! + 35_000)
    await expect(kcard(page, 1).locator('[data-testid="kcol"]')).toHaveCount(6)
    await expect(listItem(page, nD)).toHaveCount(0) // done is not in 진행 중

    // B: interest free, four paid
    await openInst(page, nB)
    await expect(strip(page, nB)).toHaveAttribute('aria-label', `${nB} 회차, 12회 중 4회 냄`)
    await expect(listItem(page, nB)).toContainText('카드 할부 12개월 · 무이자')
    await expect(listItem(page, nB)).toContainText('매달 청구')
    expect(await kvv(page, '총액')).toBe(1_899_000)
    await expect(kv(page, '총액')).toContainText('무이자')
    expect(await kvv(page, '낸 금액')).toBe(633_000)
    await expect(kv(page, '낸 금액')).toContainText('4회')
    expect(await kvv(page, '남은 금액')).toBe(1_266_000)
    await expect(kv(page, '남은 금액')).toContainText('8회')
    await expect(instRows(page)).toHaveCount(12)
    await expect(roundSt(page, /^냄$/)).toHaveCount(4)
    await expect(roundSt(page, /^다음$/)).toHaveCount(1)
    await expect(roundSt(page, /^남음$/)).toHaveCount(7)

    // C: split (one detail is open at a time)
    await openInst(page, nC)
    await expect(page.locator('[data-testid="spdet"]')).toHaveCount(1)
    await expect(listItem(page, nC)).toContainText('나눠 내기 3회')
    await expect(listItem(page, nC)).toContainText('회당')
    await expect(kv(page, '총액')).toContainText('나눠 내기 · 수수료 없음')
    expect(await kvv(page, '회당')).toBe(300_000)
    await expect(instRows(page)).toHaveCount(3)

    // A: the fee and the odd 20 won
    await openInst(page, nA)
    expect(await kvv(page, '총액')).toBe(1_325_000)
    await expect(kv(page, '총액')).toContainText('원금 ₩1,290,000 + 수수료 ₩35,000')
    expect(await kvv(page, '회당')).toBe(220_830)
    await expect(kv(page, '회당')).toContainText('마지막 회차 ₩220,850')
    await expect(instRows(page)).toHaveCount(6)
    expect(digits(await instRows(page).nth(5).locator('td').nth(2).innerText())).toBe(220_850)
    await expect(instRows(page).first().locator('td').nth(4)).toHaveText('다음')
    await expect(
      page.locator('[data-testid="spdet"]').getByText('수수료 ₩35,000을 6회에 나눠 더했어요.'),
    ).toBeVisible()
    await expect(
      page.locator('[data-testid="spdet"]').getByText('끝전 ₩20은 마지막 회차가 받아요.'),
    ).toBeVisible()
    await expect(page.locator('[data-testid="spdet"]').getByRole('status')).toHaveCount(0)
    // 수정 opens the whole-spending editor (W-7): the card's pencil and the detail's 수정
    await expect(listItem(page, nA).getByRole('button', { name: `${nA} 수정` })).toHaveCount(2)
    await expect(
      listItem(page, nA)
        .getByRole('button', { name: `${nA} 수정` })
        .first(),
    ).toBeEnabled()

    // edit round 1: 220,830 → 200,000 shows 고침 and the difference, and the month card moves
    await page.getByRole('button', { name: '1회차 수정' }).click()
    const e1 = sheet(page, `회차 수정 · ${nA} 1/6회`)
    await expect(e1).toBeVisible()
    await expect(e1.getByText('저장하면 변경 내역에 남아요.')).toBeVisible()
    await e1.getByLabel('금액 (₩)').fill('200000')
    await saveSheet(page, `회차 수정 · ${nA} 1/6회`)
    await expect(instRows(page).first()).toContainText('· 고침')
    await expect(instRows(page).nth(1)).not.toContainText('· 고침')
    await expect(page.locator('[data-testid="spdet"]').getByRole('status')).toContainText(
      '총액보다 ₩20,830 적어요',
    )
    expect(await big(page, 0)).toBe(out0 + 200_000 + 158_250)
    const got1 = ((await state(request)).spendings as unknown as Inst[]).find(
      (x) => x.id === ids[0],
    )!
    expect(got1.rounds[0]).toMatchObject({ amount: 200_000, edited: true, state: 'left' })

    // mark round 2 paid: the state alone does not mark it edited
    await page.getByRole('button', { name: '2회차 수정' }).click()
    const e2 = sheet(page, `회차 수정 · ${nA} 2/6회`)
    await e2
      .getByRole('group', { name: /^상태/ })
      .getByRole('button', { name: '냄', exact: true })
      .click()
    await saveSheet(page, `회차 수정 · ${nA} 2/6회`)
    await expect(strip(page, nA)).toHaveAttribute('aria-label', `${nA} 회차, 6회 중 1회 냄`)
    await expect(instRows(page).nth(1).locator('td').nth(4)).toHaveText('냄')
    await expect(instRows(page).nth(1)).not.toContainText('· 고침')
    const got2 = ((await state(request)).spendings as unknown as Inst[]).find(
      (x) => x.id === ids[0],
    )!
    expect(got2.rounds[1]).toMatchObject({ amount: 220_830, edited: false, state: 'paid' })
    expect(await kvv(page, '낸 금액')).toBe(220_830)

    // early payoff: the date is today, the amount the sum left; lower it; five rounds merge and one is added
    await page.getByRole('button', { name: '중도 완납', exact: true }).click()
    const po = sheet(page, `중도 완납 · ${nA}`)
    await expect(po).toBeVisible()
    expect(await readDate(fld(po, '완납일'))).toBe(todayKst())
    await expect(po.getByLabel('완납 금액 (₩)')).toHaveValue('1,083,340')
    await po.getByLabel('완납 금액 (₩)').fill('1000000')
    await saveSheet(page, `중도 완납 · ${nA}`, '완납하기')
    await expect(instRows(page)).toHaveCount(7)
    await expect(roundSt(page, /^중도 완납으로 합침$/)).toHaveCount(5)
    await expect(instRows(page).last()).toContainText('중도 완납')
    expect(digits(await instRows(page).last().locator('td').nth(2).innerText())).toBe(1_000_000)
    await expect(page.locator('[data-testid="spdet"]').getByRole('status')).toContainText(
      '총액보다 ₩104,170 적어요',
    )
    const got3 = ((await state(request)).spendings as unknown as Inst[]).find(
      (x) => x.id === ids[0],
    )!
    expect(got3.rounds.map((r) => r.state)).toEqual([
      'merged',
      'paid',
      'merged',
      'merged',
      'merged',
      'merged',
      'left',
    ])
    expect(got3.rounds[6]).toMatchObject({
      no: 7,
      amount: 1_000_000,
      date: todayKst(),
      edited: false,
    })
    // the payoff round is a card bill dated today: it counts in the month of the pay before it (spec 018 S-5, A-14 — the
    // user's rule, a bill on the pay day itself with the pay before), so it is in this month only after this month's pay
    // day (rc2-11 item 4: the test failed on days 1–25 with the seed's pay day 25)
    const s0 = (await state(request)).settings
    expect(plainPay(s0), 'calendar months and no weekend rule on the pay day').toBe(true)
    const payoffIn = cardYm(todayKst(), s0.payDay) === ym ? 1_000_000 : 0
    expect(
      await big(page, 0),
      'the merged rounds left the month, the payoff round (today) is in the month of the pay before it',
    ).toBe(out0 + 158_250 + payoffIn)
    await expect(page.getByRole('button', { name: '중도 완납', exact: true })).toBeVisible() // one round is still left

    // cancel: asks first; the left round leaves the month and the 진행 중 count
    const onBefore = await segCount(page, '진행 중')
    await page
      .locator('[data-testid="spdet"]')
      .getByRole('button', { name: '취소', exact: true })
      .click()
    const ask = page.getByRole('dialog', { name: `${nA}을(를) 취소할까요?` })
    await expect(ask).toBeVisible()
    await ask.getByRole('button', { name: '취소하기' }).click()
    await expect(ask).toBeHidden()
    expect(await segCount(page, '진행 중')).toBe(onBefore - 1)
    await seg(page).getByRole('button', { name: /^전체/ }).click()
    await openInst(page, nA)
    await expect(
      listItem(page, nA).locator('[data-testid="spi1"] [data-testid="pill"]'),
    ).toHaveText('취소')
    expect(await big(page, 0), 'a cancelled spending keeps only what was paid').toBe(out0 + 158_250)
    expect(await kvv(page, '남은 금액')).toBe(0)
    await expect(page.getByRole('button', { name: '중도 완납', exact: true })).toHaveCount(0)
    // turn it back on with the same button
    await page.getByRole('button', { name: '다시 켜기' }).click()
    await expect(
      listItem(page, nA).locator('[data-testid="spi1"] [data-testid="pill"]', { hasText: '취소' }),
    ).toHaveCount(0)
    await expect(
      page.locator('[data-testid="spdet"]').getByRole('button', { name: '취소', exact: true }),
    ).toBeVisible()
    expect(await big(page, 0)).toBe(out0 + 158_250 + payoffIn)
    expect(
      ((await state(request)).spendings as unknown as Inst[]).find((x) => x.id === ids[0])!
        .cancelled,
    ).toBe(false)

    // 버퍼 사용 is a filter like the others (spec 013 S-8)
    await dd(page, '내는 방식').click()
    await expect(page.getByRole('option', { name: /^버퍼 사용/ })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    )
    await page.keyboard.press('Escape')
    // the 카드 할부 / 나눠 내기 filter
    await choose(dd(page, '내는 방식'), { label: '나눠 내기' })
    await expect(listItem(page, nC)).toBeVisible()
    await expect(listItem(page, nB)).toHaveCount(0)
  })
})

test('(V-7) the 할부 tab and its round editor at 390px: stacked, no sideways scroll', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const n = `${MARK}-ph-${'가나다라마바사'.repeat(5)}`
  await withSpendings(
    request,
    [
      instBody(n, {
        how: 'installment',
        payBy: 'card',
        amount: 1_290_000,
        fee: 35_000,
        count: 6,
        rounds: rounds(thisYm(), 28, [220_830, 220_830, 220_830, 220_830, 220_830, 220_850]),
      }),
    ],
    async () => {
      await page.goto('/spend/inst')
      await expect(card(page)).toBeVisible()
      await openInst(page, n)
      const fits = async (what: string) => {
        const w = await page.evaluate(() => ({
          s: document.documentElement.scrollWidth,
          c: document.documentElement.clientWidth,
        }))
        expect(w.s, `${what}: scrollWidth ${w.s} > clientWidth ${w.c}`).toBeLessThanOrEqual(w.c)
      }
      // spec 022: the detail opens inside its card, under the card's own lines (was a pane below the list)
      const cb = await listItem(page, n).locator('[data-testid="spi1"]').boundingBox()
      const db = await listItem(page, n).locator('[data-testid="spdet"]').boundingBox()
      expect(db!.y, 'the detail is below the card head').toBeGreaterThanOrEqual(
        cb!.y + cb!.height - 1,
      )
      await fits('detail')
      await page.getByRole('button', { name: '1회차 수정' }).first().click()
      await expect(sheet(page, /^회차 수정/)).toBeVisible()
      await fits('round editor')
      const box = await sheet(page, /^회차 수정/).boundingBox()
      expect(box!.x + box!.width).toBeLessThanOrEqual(390)
      await sheet(page, /^회차 수정/)
        .getByRole('button', { name: '취소', exact: true })
        .click()
      await page.getByRole('button', { name: '중도 완납', exact: true }).click()
      await expect(sheet(page, /^중도 완납/)).toBeVisible()
      await fits('early payoff')
    },
  )
})
