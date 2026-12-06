import { expect, test, type Locator } from '@playwright/test'

import {
  MARK,
  api,
  type Receipt,
  state,
  won,
  digits,
  kst,
  todayKst,
  monthKo,
  kpi,
  tab,
  dialog,
  monthHead,
  row,
  leftOver,
  homeLeftOver,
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

test('receipts written the old way — two in a month, no date, no source — read back the same; an empty amount is refused', async ({
  page,
  request,
}) => {
  const st = await state(request)
  const { ym, k } = await freeMonth(request)
  const ids: string[] = []
  try {
    for (const amount of [1_000_000, 2_345_678]) {
      const res = await api(request, 'POST', '/api/income-receipts', {
        itemId: null,
        ym,
        amount,
        date: null,
        note: `${MARK}-old`,
      })
      expect(res.status).toBe(201)
      ids.push((res.json as Receipt).id)
    }
    const saved = (await state(request)).incomeReceipts.filter((r) => ids.includes(r.id))
    expect(saved.map((r) => [r.amount, r.date, r.source])).toEqual([
      [1_000_000, null, 'manual'],
      [2_345_678, null, 'manual'],
    ])
    await openAt(page, ym, k)
    const salary = row(page, 'salary')
    await expect(salary).toContainText(won(3_345_678))
    await expect(salary.locator('[data-testid="mark"][data-mark="ok"]')).toHaveCount(1)
    await salary.getByRole('button', { name: '월급 실제 금액 고치기' }).click()
    const list = dialog(page, `월급 · ${monthKo(ym)} 받은 금액`)
    await expect(list.getByTestId('receipt-list').getByRole('listitem')).toHaveCount(2)
    for (const li of await list.getByTestId('receipt-list').getByRole('listitem').all()) {
      await expect(li).toContainText('날짜 없음')
      await expect(li).toContainText(`직접 입력 · ${MARK}-old`)
    }
    await expect(list.getByTestId('receipt-sum')).toContainText(won(3_345_678))
    await list.getByRole('button', { name: `${won(1_000_000)} 고치기` }).click()
    const d = dialog(page, '실제 금액 고치기 · 월급')
    await expect(d.getByLabel('실제 금액')).toHaveValue('1,000,000')
    await expect(d.getByRole('button', { name: /^출처 / })).toContainText('직접 입력')
    await expect(d).toContainText(`이 달에 적은 다른 금액 ${won(2_345_678)}와 합해요`)
    await expect(d.getByRole('button', { name: '이 금액 지우기' })).toBeVisible()
    // emptied: refused with the old message, nothing sent
    let writes = 0
    page.on('request', (r) => {
      if (r.method() !== 'GET' && r.url().includes('/api/income-receipts')) writes++
    })
    await d.getByLabel('실제 금액').fill('')
    await d.getByRole('button', { name: '저장', exact: true }).click()
    await expect(d.getByRole('alert')).toHaveText('금액을 적어 주세요')
    expect(writes).toBe(0)
    await d.getByRole('button', { name: '취소', exact: true }).click()
    await expect(d).toBeHidden()
    expect((await state(request)).incomeReceipts.filter((r) => ids.includes(r.id))).toEqual(saved)
    expect(st.settings.netPay).toBeGreaterThanOrEqual(0)
  } finally {
    for (const id of ids) await api(request, 'DELETE', `/api/income-receipts/${id}`)
  }
})

test('other income: written for today, it adds to the month and to its 여유; edited; deleted after the question', async ({
  page,
  request,
}) => {
  const name = `${MARK}-ex`
  const mine = async () =>
    (await state(request)).incomeExtras.filter((x) => x.name.startsWith(name))
  try {
    const home0 = await homeLeftOver(page)
    await openIncome(page)
    const total0 = digits(await kpi(page, 'received').innerText())
    const left0 = await leftOver(page)
    expect(left0).toBe(home0)
    await page.getByRole('button', { name: '기타 수입', exact: true }).first().click()
    let d = dialog(page, '기타 수입 적기')
    await d.getByLabel('이름').fill(name)
    await d.getByLabel('받은 금액').fill('45000')
    await d.getByRole('button', { name: '저장', exact: true }).click()
    await expect(d).toBeHidden()
    const [made] = await mine()
    expect(made).toMatchObject({ name, amount: 45_000, date: todayKst() })
    const line = page.getByTestId(`inc-extra-${made!.id}`)
    await expect(line).toContainText(name)
    await expect(line).toContainText('기타')
    await expect(line).toContainText('한 번 들어온 돈')
    await expect(kpi(page, 'received')).toHaveText(won(total0 + 45_000))
    expect(await leftOver(page)).toBe(left0 + 45_000)
    expect(await homeLeftOver(page)).toBe(home0 + 45_000)
    await openIncome(page)
    await line.getByRole('button', { name: `${name} 고치기` }).click()
    d = dialog(page, '기타 수입 수정')
    await expect(d.getByLabel('이름')).toHaveValue(name)
    await d.getByLabel('받은 금액').fill('46000')
    await d.getByRole('button', { name: '저장', exact: true }).click()
    await expect(d).toBeHidden()
    expect((await mine())[0]).toMatchObject({ amount: 46_000 })
    await expect(kpi(page, 'received')).toHaveText(won(total0 + 46_000))
    await line.getByRole('button', { name: `${name} 고치기` }).click()
    await dialog(page, '기타 수입 수정').getByRole('button', { name: '삭제', exact: true }).click()
    await dialog(page, `${name}을(를) 삭제할까요?`)
      .getByRole('button', { name: '삭제', exact: true })
      .click()
    await expect(dialog(page, '기타 수입 수정')).toBeHidden()
    expect(await mine()).toHaveLength(0)
    await expect(kpi(page, 'received')).toHaveText(won(total0))
  } finally {
    for (const x of await mine()) await api(request, 'DELETE', `/api/income-extras/${x.id}`)
  }
})

// was rc1-calc.spec.ts A-46 (review 6 finding 1): the pay day in 수입 › 월급 고치기 moves a pay month's dates.
test('(A-46) 월급: the amount saved and read back; under a pay basis a changed pay day is asked first — cancelled, nothing is saved and the dialog keeps what was typed; the calendar basis is not asked', async ({
  page,
  request,
}) => {
  const s0 = (await state(request)).settings
  const prefs = (await state(request)).preferences
  const pay0 = Number(s0.netPay)
  const ask = dialog(page, '달의 기준을 바꿀까요?')
  const saved = async () => {
    const x = (await state(request)).settings
    return [Number(x.netPay), x.payDay]
  }
  async function open() {
    await tab(page, '정기 수입')
    await page.getByTestId('reg-salary').getByRole('button', { name: '월급 고치기' }).click()
    return dialog(page, '월급')
  }
  const save = (d: Locator) => d.getByRole('button', { name: '저장', exact: true }).click()
  try {
    expect(
      (
        await api(request, 'PUT', '/api/preferences', {
          ...prefs,
          dateFormat: 'iso',
          language: 'ko',
        })
      ).status,
    ).toBe(200)
    expect(
      (
        await api(request, 'PUT', '/api/settings', {
          ...s0,
          payDay: 10,
          transferDay: 11,
          billingDay: 14,
          payShift: 'none',
          monthBasis: 'pay',
          monthBasisCardId: null,
          monthNaming: 'auto',
        })
      ).status,
    ).toBe(200)
    await openIncome(page)
    // the amount alone: no question
    let d = await open()
    await expect(d.getByRole('button', { name: /^월급일 / })).toContainText('10일')
    await d.getByLabel('월 실수령 (예상 금액)').fill(String(pay0 + 1_000))
    await save(d)
    await expect(d).toBeHidden()
    await expect(ask).toHaveCount(0)
    expect(await saved()).toEqual([pay0 + 1_000, 10])
    await expect(page.getByTestId('reg-salary')).toContainText(won(pay0 + 1_000))
    // the pay day: asked; cancelled, nothing saved, the dialog keeps what was typed
    d = await open()
    await d.getByLabel('월 실수령 (예상 금액)').fill(String(pay0 + 2_000))
    await pick(d, '월급일', '20일')
    await save(d)
    await expect(ask).toContainText('달 이름은 그대로이고, 그 달이 가리키는 날짜가 바뀌어요.')
    await expect(ask.getByTestId('month-ask')).toContainText(
      /지금 이번 달\s*\d{4}\.\d{2} · \d{2}-10~\d{2}-09/,
    )
    await expect(ask.getByTestId('month-ask')).toContainText(
      /바꾼 뒤 이번 달\s*\d{4}\.\d{2} · \d{2}-20~\d{2}-19/,
    )
    await ask.getByRole('button', { name: '취소', exact: true }).click()
    await expect(ask).toBeHidden()
    expect(await saved()).toEqual([pay0 + 1_000, 10])
    await expect(d.getByLabel('월 실수령 (예상 금액)')).toHaveValue(
      (pay0 + 2_000).toLocaleString('en-US'),
    )
    await expect(d.getByRole('button', { name: /^월급일 / })).toContainText('20일')
    // confirmed: both saved with one request
    await save(d)
    const put = page.waitForResponse(
      (r) => r.request().method() === 'PUT' && new URL(r.url()).pathname === '/api/settings',
    )
    await ask.getByRole('button', { name: '바꾸기', exact: true }).click()
    expect((await put).ok()).toBe(true)
    await expect(ask).toBeHidden()
    await expect(d).toBeHidden()
    expect(await saved()).toEqual([pay0 + 2_000, 20])
    await expect(page.getByTestId('reg-salary')).toContainText('매달 20일')

    // the calendar basis: saved without a question; the old amount saved back and read back
    expect(
      (
        await api(request, 'PUT', '/api/settings', {
          ...s0,
          payDay: 20,
          payShift: 'none',
          monthBasis: 'calendar',
          monthBasisCardId: null,
        })
      ).status,
    ).toBe(200)
    await openIncome(page)
    d = await open()
    await pick(d, '월급일', '10일')
    await d.getByLabel('월 실수령 (예상 금액)').fill(String(pay0))
    await save(d)
    await expect(d).toBeHidden()
    await expect(ask).toHaveCount(0)
    expect(await saved()).toEqual([pay0, 10])
    await expect(page.getByTestId('reg-salary')).toContainText(won(pay0))
    await expect(page.getByTestId('reg-salary')).toContainText('매달 10일')
  } finally {
    expect((await api(request, 'PUT', '/api/settings', s0)).status).toBe(200)
    await api(request, 'PUT', '/api/preferences', prefs)
  }
})

// was rc1-calc.spec.ts A-47 (review 6 finding 3): the list names the month that really counts a yearly income next.
test('(A-47) a yearly income\'s "다음" is the month whose period holds its date — a pay basis of the 25th puts the 28th in the next month; the calendar basis the month of its number', async ({
  page,
  request,
}) => {
  const st = await state(request)
  const s0 = st.settings
  const prefs = st.preferences
  const now = new Date(kst().slice(0, 10) + 'T00:00:00')
  const t = new Date(now.getFullYear(), now.getMonth() + (now.getDate() >= 25 ? 1 : 0), 1)
  const after = new Date(t.getFullYear(), t.getMonth() + 1, 1)
  const word = (d: Date) => `다음: ${d.getFullYear()}년 ${d.getMonth() + 1}월`
  const name = `${MARK}-yearly`
  const made = await api(request, 'POST', '/api/incomes', {
    name,
    cycle: 'yearly',
    month: t.getMonth() + 1,
    day: 28,
    amount: 400_000,
    note: '',
  })
  expect(made.status).toBe(201)
  const id = (made.json as { id: string }).id
  try {
    expect(
      (await api(request, 'PUT', '/api/preferences', { ...prefs, language: 'ko' })).status,
    ).toBe(200)
    expect(
      (
        await api(request, 'PUT', '/api/settings', {
          ...s0,
          payDay: 25,
          payShift: 'none',
          monthBasis: 'pay',
          monthBasisCardId: null,
          monthNaming: 'auto',
        })
      ).status,
    ).toBe(200)
    await openIncome(page)
    await expect(monthHead(page)).toHaveText(`${t.getMonth() + 1}월 합계`)
    await expect(page.getByTestId('income-month')).not.toContainText(name)
    await tab(page, '정기 수입')
    await expect(page.getByTestId(`reg-${id}`)).toContainText(word(after))
    await expect(page.getByTestId(`reg-${id}`)).not.toContainText(word(t))
    expect(
      (
        await api(request, 'PUT', '/api/settings', {
          ...s0,
          payDay: 25,
          payShift: 'none',
          monthBasis: 'calendar',
          monthBasisCardId: null,
        })
      ).status,
    ).toBe(200)
    await openIncome(page)
    await tab(page, '받은 돈')
    await expect(monthHead(page)).toHaveText(`${now.getMonth() + 1}월 합계`)
    await tab(page, '정기 수입')
    await expect(page.getByTestId(`reg-${id}`)).toContainText(word(t))
  } finally {
    await api(request, 'DELETE', `/api/incomes/${id}`)
    expect((await api(request, 'PUT', '/api/settings', s0)).status).toBe(200)
    await api(request, 'PUT', '/api/preferences', prefs)
  }
})

test('the memo is a default field in every dialog: always shown, several lines, saved and read back as typed', async ({
  page,
  request,
}) => {
  const name = `${MARK}-memo`
  const memo = `${MARK} first line\nsecond line`
  const mine = async () => (await state(request)).incomes.filter((x) => x.name === name)
  const isArea = (l: Locator) => l.evaluate((e) => e.tagName === 'TEXTAREA')
  try {
    await openIncome(page)
    // 수입 추가: the memo is a textarea from the start, no "+ 메모" to open first
    await page.getByRole('button', { name: '수입 추가' }).first().click()
    let d = dialog(page, '수입 추가')
    await expect(d.getByLabel('메모')).toBeVisible()
    expect(await isArea(d.getByLabel('메모'))).toBe(true)
    await d.getByLabel('이름').fill(name)
    await d.getByLabel('예상 금액').fill('10000')
    await d.getByLabel('메모').fill(memo)
    await d.getByRole('button', { name: '저장', exact: true }).click()
    await expect(d).toBeHidden()
    const [made] = await mine()
    expect(made!.note).toBe(memo)
    await tab(page, '정기 수입')
    await page.getByRole('button', { name: `${name} 고치기` }).click()
    d = dialog(page, `수입 수정 · ${name}`)
    await expect(d.getByLabel('메모')).toHaveValue(memo)
    await d.getByRole('button', { name: '취소', exact: true }).click()
    await tab(page, '받은 돈')

    // the actual-amount dialog
    await row(page, made!.id)
      .getByRole('button', { name: `${name} 실제 금액 넣기` })
      .click()
    d = dialog(page, `실제 금액 넣기 · ${name}`)
    expect(await isArea(d.getByLabel('메모'))).toBe(true)
    await d.getByLabel('메모').fill(memo)
    await d.getByRole('button', { name: '저장', exact: true }).click()
    await expect(d).toBeHidden()
    const rc = (await state(request)).incomeReceipts.filter((r) => r.itemId === made!.id)
    expect(rc.map((r) => r.note)).toEqual([memo])

    // 기타 수입
    await page.getByRole('button', { name: '기타 수입', exact: true }).first().click()
    d = dialog(page, '기타 수입 적기')
    await expect(d.getByLabel('메모')).toBeVisible()
    expect(await isArea(d.getByLabel('메모'))).toBe(true)
    await d.getByRole('button', { name: '취소', exact: true }).click()
    await expect(d).toBeHidden()
  } finally {
    for (const x of await mine()) await api(request, 'DELETE', `/api/incomes/${x.id}`)
  }
})

test('on a phone, choosing 해마다 moves nothing: the month comes beside the day, the fields under it and the save button stay', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openIncome(page)
  await page.getByRole('button', { name: '수입 추가' }).first().click()
  const d = dialog(page, '수입 추가')
  const at = async () =>
    Promise.all(
      [
        d.getByRole('button', { name: '해마다', exact: true }),
        d.getByRole('button', { name: /^들어오는 날 / }),
        d.getByLabel('예상 금액'),
        d.getByLabel('메모'),
        d.getByRole('button', { name: '저장', exact: true }),
      ].map(async (l) => {
        const b = (await l.boundingBox())!
        return [Math.round(b.x), Math.round(b.y)]
      }),
    )
  const before = await at()
  await d.getByRole('button', { name: '해마다', exact: true }).click()
  await expect(d.getByRole('button', { name: /^들어오는 달 / })).toBeVisible()
  expect(await at()).toEqual(before)
  const day = (await d.getByRole('button', { name: /^들어오는 날 / }).boundingBox())!
  const mon = (await d.getByRole('button', { name: /^들어오는 달 / }).boundingBox())!
  expect(Math.round(mon.y), 'the month beside the day').toBe(Math.round(day.y))
  await expect(d.getByRole('button', { name: '저장', exact: true })).toBeInViewport()
  await d.getByRole('button', { name: '취소', exact: true }).click()
})
