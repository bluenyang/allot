// 수입 rebuilt from the design system kit (0.1.10 UI rebuild of spec 014 S-2–S-4, spec 020 R-5; replaces the specs of the
// removed screen: the old income.spec.ts, rc3-income.spec.ts and the two 수입 tests of rc1-calc.spec.ts, A-46 and A-47).
// The hero answers expected / received / difference → 여유 with the bar; the tabs 받은 돈 (the month's lines with their
// marks and receipt buttons), 정기 수입 (the salary and the regular incomes, each with its dialog) and 예상과의 차이 (six
// months); the info box only shows. Every input opens in a kit dialog. Rows made here carry the run mark or are listed by
// id and are removed in `finally`; the settings and preferences changed here are put back.

import { expect, test } from '@playwright/test'

import {
  MARK,
  api,
  state,
  won,
  digits,
  thisYm,
  ymAdd,
  monthKo,
  kpi,
  tab,
  dialog,
  row,
  leftOver,
  openIncome,
  openAt,
  freeMonth,
  pick,
} from './income-helpers'

// It writes rows and settings: only on the throwaway test server (:15174), never the staging stack the user uses.
const TEST_SERVER = 'http://127.0.0.1:15174'
if ((process.env.BASE ?? '') !== TEST_SERVER)
  throw new Error(
    `income.spec runs only against ${TEST_SERVER} (BASE=${process.env.BASE ?? 'unset'})`,
  )

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
})

test('on a phone nothing scrolls sideways and the tiles keep their names whole', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openIncome(page)
  // the phone's tabs are the same page tabs as the desktop's (spec 022, one tab style)
  for (const name of [/^받은 돈/, /^정기 수입/, /^예상과의 차이/]) {
    await page.getByRole('tab', { name }).click()
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
      String(name),
    ).toBe(true)
  }
  // the 받은 돈 number's name on one line
  const label = page.locator('[data-testid="isum"] [data-kpi="received"] small').first()
  const box = (await label.boundingBox())!
  expect(box.height).toBeLessThan(24)
})

test('a regular income: added, edited to yearly (the day stays, the month comes beside it), deleted with its receipts — the question says so', async ({
  page,
  request,
}) => {
  const ym = thisYm()
  const name = `${MARK}-reg`
  const mine = async () => (await state(request)).incomes.filter((x) => x.name.startsWith(name))
  try {
    await openIncome(page)
    const exp0 = digits(await kpi(page, 'expected').innerText())
    await page.getByRole('button', { name: '수입 추가' }).first().click()
    let d = dialog(page, '수입 추가')
    await d.getByLabel('이름').fill(name)
    await pick(d, '들어오는 날', '10일')
    // nothing typed for the amount: refused with the old message, nothing saved
    await d.getByRole('button', { name: '저장', exact: true }).click()
    await expect(d.getByRole('alert')).toHaveText('금액을 적어 주세요')
    await d.getByLabel('예상 금액').fill('150000')
    await d.getByRole('button', { name: '저장', exact: true }).click()
    await expect(d).toBeHidden()
    const [made] = await mine()
    expect(made).toMatchObject({
      name,
      cycle: 'monthly',
      month: null,
      day: 10,
      amount: 150_000,
      accountId: null,
    })
    await expect(row(page, made!.id)).toContainText('매달 10일')
    await expect(row(page, made!.id).locator('[data-testid="mark"][data-mark="est"]')).toHaveCount(
      1,
    )
    await expect(kpi(page, 'expected')).toHaveText(won(exp0 + 150_000))

    // monthly → yearly in another month: the day keeps its place, the month appears; it leaves this month's lines
    const other = ymAdd(ym, 2)
    const title = `수입 수정 · ${name}`
    await tab(page, '정기 수입')
    await page.getByRole('button', { name: `${name} 고치기` }).click()
    d = dialog(page, title)
    await expect(d.getByLabel('이름')).toHaveValue(name)
    const dayAt = (await d.getByRole('button', { name: /^들어오는 날 / }).boundingBox())!
    await d.getByRole('button', { name: '해마다', exact: true }).click()
    const dayNow = (await d.getByRole('button', { name: /^들어오는 날 / }).boundingBox())!
    expect([dayNow.x, dayNow.y]).toEqual([dayAt.x, dayAt.y])
    await pick(d, '들어오는 달', `${Number(other.slice(5, 7))}월`)
    await d.getByLabel('예상 금액').fill('1000000')
    await d.getByRole('button', { name: '저장', exact: true }).click()
    await expect(d).toBeHidden()
    const [edited] = await mine()
    expect(edited).toMatchObject({
      cycle: 'yearly',
      month: Number(other.slice(5, 7)),
      day: 10,
      amount: 1_000_000,
    })
    await expect(page.getByTestId(`reg-${made!.id}`)).toContainText('해마다')
    await expect(page.getByTestId(`reg-${made!.id}`)).toContainText(
      `다음: ${other.slice(0, 4)}년 ${monthKo(other)}`,
    )
    await tab(page, '받은 돈')
    await expect(row(page, made!.id)).toHaveCount(0)
    await expect(kpi(page, 'expected')).toHaveText(won(exp0))

    // a receipt for it goes with it, and the question says so; 그대로 두기 keeps it
    expect(
      (
        await api(request, 'POST', '/api/income-receipts', {
          itemId: made!.id,
          ym: other,
          amount: 900_000,
          date: null,
          note: MARK,
        })
      ).status,
    ).toBe(201)
    await openIncome(page)
    await tab(page, '정기 수입')
    await page.getByRole('button', { name: `${name} 고치기` }).click()
    await dialog(page, title).getByRole('button', { name: '삭제', exact: true }).click()
    const ask = dialog(page, `${name}을(를) 삭제할까요?`)
    await expect(ask).toContainText('받은 금액 1건도 같이 지워져요')
    await ask.getByRole('button', { name: '그대로 두기' }).click()
    await expect(ask).toBeHidden()
    expect(await mine()).toHaveLength(1)
    await dialog(page, title).getByRole('button', { name: '삭제', exact: true }).click()
    await dialog(page, `${name}을(를) 삭제할까요?`)
      .getByRole('button', { name: '삭제', exact: true })
      .click()
    await expect(dialog(page, title)).toBeHidden()
    expect(await mine()).toHaveLength(0)
    expect((await state(request)).incomeReceipts.filter((r) => r.itemId === made!.id)).toHaveLength(
      0,
    )
    await expect(page.getByTestId(`reg-${made!.id}`)).toHaveCount(0)
  } finally {
    for (const x of await mine()) await api(request, 'DELETE', `/api/incomes/${x.id}`)
  }
})

test("the salary's actual amount: 확인됨 with the difference and the 여유 moving by it; a second one adds up through the list; each removed alone", async ({
  page,
  request,
}) => {
  const st = await state(request)
  const pay = st.settings.netPay
  const { ym, k } = await freeMonth(request)
  const before = new Set(st.incomeReceipts.map((r) => r.id))
  const made = async () => (await state(request)).incomeReceipts.filter((r) => !before.has(r.id))
  const salary = row(page, 'salary')
  try {
    await openAt(page, ym, k)
    await expect(salary.locator('[data-testid="mark"][data-mark="est"]')).toHaveCount(1)
    const left0 = await leftOver(page)
    const total0 = digits(await kpi(page, 'received').innerText())

    await salary.getByRole('button', { name: '월급 실제 금액 넣기' }).click()
    let d = dialog(page, '실제 금액 넣기 · 월급')
    // the amount starts at the expected one, the source at 직접 입력
    await expect(d.getByLabel('실제 금액')).toHaveValue(pay.toLocaleString('en-US'))
    await expect(d).toContainText('예상과 같아요')
    await expect(d.getByRole('button', { name: /^출처 / })).toContainText('직접 입력')
    await d.getByLabel('실제 금액').fill(String(pay + 12_345))
    await expect(d).toContainText('예상보다 +₩12,345')
    await expect(d).toContainText(`${monthKo(ym)} 여유 ${won(left0)} → ${won(left0 + 12_345)}`)
    await pick(d, '출처', '영수증')
    await d.getByLabel('메모').fill(MARK)
    await d.getByRole('button', { name: '저장', exact: true }).click()
    await expect(d).toBeHidden()
    const [r1] = await made()
    expect(r1).toMatchObject({
      itemId: null,
      ym,
      amount: pay + 12_345,
      date: null,
      source: 'receipt',
      note: MARK,
    })
    await expect(salary.locator('[data-testid="mark"][data-mark="ok"]')).toHaveCount(1)
    await expect(salary).toContainText(won(pay + 12_345))
    // spec 022: the table's mark carries the difference (its label and drawn tooltip); the row no longer prints it
    await expect(salary.locator('[data-testid="mark"]')).toHaveAttribute('aria-label', /12,345/)
    await expect(kpi(page, 'received')).toHaveText(won(total0 + 12_345))
    expect(await leftOver(page), 'the 여유 moves by the difference').toBe(left0 + 12_345)

    // a second one: the row opens the month's list; 추가 starts at nothing missing (₩0) and counts the first one
    await salary.getByRole('button', { name: '월급 실제 금액 고치기' }).click()
    const listTitle = `월급 · ${monthKo(ym)} 받은 금액`
    let list = dialog(page, listTitle)
    await expect(list.getByTestId('receipt-list').getByRole('listitem')).toHaveCount(1)
    await expect(list.getByTestId('receipt-list')).toContainText(`날짜 없음`)
    await expect(list.getByTestId('receipt-list')).toContainText(`영수증 · ${MARK}`)
    await list.getByRole('button', { name: '추가', exact: true }).click()
    d = dialog(page, '실제 금액 넣기 · 월급')
    await expect(d.getByLabel('실제 금액')).toHaveValue('0')
    await expect(d).toContainText(`이 달에 적은 다른 금액 ${won(pay + 12_345)}와 합해요`)
    await d.getByLabel('실제 금액').fill('5000')
    await expect(d).toContainText('예상보다 +₩17,345')
    await d.getByRole('button', { name: '저장', exact: true }).click()
    // saved from the list, it goes back to the list, now with both and their sum
    list = dialog(page, listTitle)
    await expect(list.getByTestId('receipt-list').getByRole('listitem')).toHaveCount(2)
    await expect(list.getByTestId('receipt-sum')).toContainText(won(pay + 17_345))
    await list.getByRole('button', { name: '닫기', exact: true }).last().click()
    await expect(list).toBeHidden()
    await expect(salary).toContainText(won(pay + 17_345))
    expect(await leftOver(page)).toBe(left0 + 17_345)

    // one of the two removed alone ("이 금액 지우기"); the last one left reads "아직 안 들어옴" and puts the line back to 예상
    await salary.getByRole('button', { name: '월급 실제 금액 고치기' }).click()
    await dialog(page, listTitle).getByRole('button', { name: '₩5,000 고치기' }).click()
    d = dialog(page, '실제 금액 고치기 · 월급')
    await d.getByRole('button', { name: '이 금액 지우기' }).click()
    await expect(
      dialog(page, listTitle).getByTestId('receipt-list').getByRole('listitem'),
    ).toHaveCount(1)
    await dialog(page, listTitle)
      .getByRole('button', { name: `${won(pay + 12_345)} 고치기` })
      .click()
    d = dialog(page, '실제 금액 고치기 · 월급')
    await expect(d.getByLabel('메모')).toHaveValue(MARK)
    await d.getByRole('button', { name: '아직 안 들어옴' }).click()
    await expect(d).toBeHidden()
    await expect(dialog(page, listTitle)).toHaveCount(0)
    expect(await made()).toHaveLength(0)
    await expect(salary.locator('[data-testid="mark"][data-mark="est"]')).toHaveCount(1)
    expect(await leftOver(page)).toBe(left0)
  } finally {
    for (const x of await made()) await api(request, 'DELETE', `/api/income-receipts/${x.id}`)
  }
})
