import { expect, test } from '@playwright/test'

import { deleteInSheet, fillDate, fld, go, readDate, saveSheet, sheet } from './helpers'
import {
  MARK,
  api,
  state,
  thisYm,
  lump,
  withSpendings,
  digits,
  ymAdd,
  type R,
  rounds,
  instBody,
  kv,
  listItem,
  openInst,
  kcard,
  kval,
  EDM,
  mineEd,
  byName,
  cleanEd,
  grp,
  next,
  planRows,
  ask,
  fillBought,
} from './spending-helpers'

test('(S-4, S-6, W-7) 수정: no change keeps the rounds as they were, edited flags and paid marks included; a change asks before the rounds are worked out again', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const name = `${EDM}-re`
  const ym = ymAdd(thisYm(), 1)
  const original: R[] = [
    { no: 1, date: `${ym}-16`, amount: 100_000, state: 'paid', edited: false },
    { no: 2, date: `${ymAdd(ym, 1)}-20`, amount: 110_000, state: 'left', edited: true },
    { no: 3, date: `${ymAdd(ym, 2)}-16`, amount: 90_000, state: 'left', edited: false },
  ]
  try {
    const made = await api(
      request,
      'POST',
      '/api/spendings',
      instBody(name, {
        how: 'installment',
        payBy: 'card',
        amount: 300_000,
        count: 3,
        rounds: original,
      }),
    )
    expect(made.status).toBe(201)
    await page.goto('/spend/inst')
    await listItem(page, name)
      .getByRole('button', { name: `${name} 수정` })
      .first()
      .click()
    const s = sheet(page, `할부 수정 · ${name}`)
    await expect(s).toBeVisible()
    await expect(s.getByTestId('sp-name')).toHaveValue(name)
    await expect(s.locator('#sp-amount')).toHaveValue('300,000')
    await next(s)
    await expect(
      grp(s, '할부 개월').getByRole('button', { name: '3개월', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true')
    await expect(
      grp(s, '이자').getByRole('button', { name: '무이자', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true')
    await expect(readDate(fld(s, '첫 청구일'))).resolves.toBe(original[0]!.date)
    await next(s)
    // the stored rounds are shown as they are, without a warning
    await expect(planRows(s)).toHaveCount(3)
    await expect(planRows(s).nth(1)).toContainText('고침')
    await expect(planRows(s).nth(0)).toContainText('냄')
    await expect(planRows(s).nth(1)).toContainText('₩110,000')
    await expect(s.getByTestId('sp-replan')).toHaveCount(0)
    await s.getByTestId('sp-note').fill('고친 메모') // spec 022: the memo field is always shown
    await saveSheet(page, `할부 수정 · ${name}`)
    let got = await byName(request, 're')
    expect(got.note).toBe('고친 메모')
    expect(got.rounds, 'the rounds are exactly as they were').toEqual(original)

    // 6 months instead of 3: the editor warns, and asks again on save; "취소" there saves nothing
    await page.getByRole('button', { name: `${name} 수정` }).click()
    const e = sheet(page, `할부 수정 · ${name}`)
    await expect(e).toBeVisible()
    await next(e)
    await grp(e, '할부 개월').getByRole('button', { name: '6개월', exact: true }).click()
    await next(e)
    await expect(planRows(e)).toHaveCount(6)
    await expect(e.getByTestId('sp-replan')).toContainText('냄 1개 · 고친 회차 1개')
    await expect(planRows(e).first()).toContainText('냄') // the new rounds show their states
    await expect(planRows(e).nth(1)).toContainText('남음')
    await e.getByRole('button', { name: '저장', exact: true }).click()
    const q = ask(page)
    await expect(q).toHaveAccessibleName('회차를 다시 계산할까요?')
    await q.getByRole('button', { name: '취소', exact: true }).click()
    await expect(q).toBeHidden()
    await expect(e).toBeVisible()
    expect((await byName(request, 're')).rounds, 'nothing was saved').toEqual(original)
    await e.getByRole('button', { name: '저장', exact: true }).click()
    await ask(page).getByRole('button', { name: '다시 계산하고 저장', exact: true }).click()
    await expect(e).toBeHidden()
    got = await byName(request, 're')
    expect(got.count).toBe(6)
    expect(got.rounds.map((r) => r.amount)).toEqual(Array(6).fill(50_000))
    expect(got.rounds.map((r) => r.state)).toEqual(['paid', 'left', 'left', 'left', 'left', 'left'])
    expect(got.rounds.every((r) => !r.edited)).toBe(true)
    expect(got.rounds[0]!.date).toBe(original[0]!.date) // the first date is kept
    expect(got.rounds.map((r) => r.date.slice(0, 7))).toEqual(
      [0, 1, 2, 3, 4, 5].map((k) => ymAdd(ym, k)),
    )
  } finally {
    await cleanEd(request)
  }
})

test('(S-6, W-7) 일반 수정: mark the single round 냄, then delete inside the editor after a confirmation', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const name = `${EDM}-gen`
  try {
    expect(
      (await api(request, 'POST', '/api/spendings', { ...lump(name, 55_000, 'salary') })).status,
    ).toBe(201)
    await page.goto('/spend/general')
    await page.getByRole('button', { name: `${name} 수정` }).click()
    const s = sheet(page, `지출 수정 · ${name}`)
    await expect(s).toBeVisible()
    await next(s)
    await next(s)
    await expect(grp(s, '상태').getByRole('button', { name: '남음', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await grp(s, '상태').getByRole('button', { name: '냄', exact: true }).click()
    await saveSheet(page, `지출 수정 · ${name}`)
    const got = await byName(request, 'gen')
    expect(got.rounds).toHaveLength(1)
    expect(got.rounds[0]).toMatchObject({ state: 'paid', amount: 55_000, edited: false })
    await expect(
      page.locator('table[data-testid="sptbl"] tbody tr').filter({ hasText: name }),
    ).toContainText('확인됨') // 냄: confirmed at its amount (spec 022's mark)

    // cancel the confirmation: still there; confirm: gone
    await page.getByRole('button', { name: `${name} 수정` }).click()
    const e = sheet(page, `지출 수정 · ${name}`)
    await next(e)
    await next(e)
    await e.getByRole('button', { name: '삭제', exact: true }).click()
    const q = ask(page)
    await expect(q).toHaveAccessibleName(`${name}을(를) 삭제할까요?`)
    await q.getByRole('button', { name: '취소', exact: true }).click()
    await expect(q).toBeHidden()
    expect(await mineEd(request)).toHaveLength(1)
    await deleteInSheet(page, `지출 수정 · ${name}`)
    expect(await mineEd(request), 'the spending and its rounds are gone').toHaveLength(0)
    await expect(page.getByRole('button', { name: `${name} 수정` })).toHaveCount(0)
  } finally {
    await cleanEd(request)
  }
})

test('(V-6 preservation) 기록 추가 still saves 확인할 것 and 일정 (with a month range) and still goes on to the subscription editor', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const text = `${EDM}-todo`
  const title = `${EDM}-ev`
  type Mini = {
    checks: { id: string; text: string; done: boolean }[]
    events: { id: string; when: string; kind: string; title: string; state: string }[]
  }
  const st = async () => (await state(request)) as unknown as Mini
  try {
    await go(page, 'home')
    await page.getByRole('button', { name: '기록 추가', exact: true }).click()
    const m = sheet(page, '기록 추가')
    // 확인할 것 is the first kind and saves its text with done = false
    await m.getByRole('textbox', { name: /^내용/ }).fill(text)
    await saveSheet(page, '기록 추가')
    const todo = (await st()).checks.find((c) => c.text === text)
    expect(todo, '확인할 것 saved').toMatchObject({ text, done: false })
    // 일정: the 시기 is text, a month range stays a month range, the 종류 defaults to what it was
    await page.getByRole('button', { name: '기록 추가', exact: true }).click()
    await m.getByRole('radio', { name: /^일정/ }).click()
    await m.getByLabel('제목').fill(title)
    await m.getByLabel('날짜 또는 월').fill('2027-01~02')
    await saveSheet(page, '기록 추가')
    const ev = (await st()).events.find((e) => e.title === title)
    expect(ev, '일정 saved').toMatchObject({ when: '2027-01~02', kind: '저축', state: 'todo' })
    // 구독 goes on to the subscription editor, as before
    await page.getByRole('button', { name: '기록 추가', exact: true }).click()
    await m.getByRole('radio', { name: /^구독/ }).click()
    await expect(m.getByRole('button', { name: '다음', exact: true })).toBeVisible()
    await m.getByRole('button', { name: '다음', exact: true }).click()
    await expect(page).toHaveURL(/\/spend\/subs$/)
    await expect(sheet(page, '구독 추가')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(sheet(page, '구독 추가')).toBeHidden()
  } finally {
    const now = await st()
    for (const c of now.checks.filter((x) => x.text === text))
      await api(request, 'DELETE', `/api/checks/${c.id}`)
    for (const e of now.events.filter((x) => x.title === title))
      await api(request, 'DELETE', `/api/events/${e.id}`)
    const after = await st()
    expect(after.checks.filter((x) => x.text === text)).toHaveLength(0)
    expect(after.events.filter((x) => x.title === title)).toHaveLength(0)
  }
})

test('(review 7, S-3) a USD installment keeps the rate and the buffer it was saved with: a changed buffer moves no total, KPI or difference', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const before = (await state(request)) as unknown as { settings: Record<string, unknown> }
  const settings = before.settings
  const n = `${MARK}-usdi`
  // USD 100 at 1,000 with a 3% buffer is 103,000 over 2 rounds; the fee on a card installment adds 4,000
  const body = {
    ...instBody(n, {
      how: 'installment',
      payBy: 'card',
      amount: 100,
      fee: 4_000,
      count: 2,
      rounds: rounds(thisYm(), 28, [53_500, 53_500]),
    }),
    currency: 'USD',
    fxRate: 1000,
    fxBuffer: 3,
  }
  const feeKpi = async () => kval(page, 2)
  try {
    await withSpendings(request, [body], async () => {
      await page.goto('/spend/inst')
      await openInst(page, n)
      const totals = async () => ({
        total: await kv(page, '총액').innerText(),
        fee: await feeKpi(),
        left: await kval(page, 0),
        sub: await kcard(page, 2).innerText(),
      })
      expect(digits(await kv(page, '총액').locator('[data-testid="kv-v"]').innerText())).toBe(
        107_000,
      )
      await expect(kv(page, '총액')).toContainText('원금 ₩103,000 + 수수료 ₩4,000')
      await expect(page.locator('[data-testid="spdet"]').getByRole('status')).toHaveCount(0)
      const t0 = await totals()
      expect(
        (await api(request, 'PUT', '/api/settings', { ...settings, fxBuffer: 9 })).status,
      ).toBe(200)
      await page.reload()
      await openInst(page, n)
      expect(
        await totals(),
        'the total, the fee card and the left card did not move with the buffer',
      ).toEqual(t0)
      await expect(page.locator('[data-testid="spdet"]').getByRole('status')).toHaveCount(0)
      // a round marked paid or paid off at the same amount creates no difference either
      await page.getByRole('button', { name: '1회차 수정' }).click()
      const e = sheet(page, `회차 수정 · ${n} 1/2회`)
      await e
        .getByRole('group', { name: /^상태/ })
        .getByRole('button', { name: '냄', exact: true })
        .click()
      await saveSheet(page, `회차 수정 · ${n} 1/2회`)
      await expect(page.locator('[data-testid="spdet"]').getByRole('status')).toHaveCount(0)
      expect(digits(await kv(page, '총액').locator('[data-testid="kv-v"]').innerText())).toBe(
        107_000,
      )
    })
  } finally {
    await api(request, 'PUT', '/api/settings', settings)
  }
})

test('(review 7, S-4) the per-round amount is not the odd last round: 1,001 won in 2 rounds is 500 + 501; with the first rounds edited the next plain one is used', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const two = `${MARK}-two`,
    four = `${MARK}-four`
  const mk = (name: string, amounts: number[], edited: number[]) =>
    instBody(name, {
      how: 'split',
      payBy: 'salary',
      amount: amounts.reduce((a, b) => a + b, 0),
      count: amounts.length,
      rounds: rounds(ymAdd(thisYm(), 1), 25, amounts).map((r, i) => ({
        ...r,
        edited: edited.includes(i),
      })),
    })
  await withSpendings(
    request,
    [mk(two, [500, 501], []), mk(four, [900, 900, 500, 501], [0, 1])],
    async () => {
      await page.goto('/spend/inst')
      await openInst(page, two)
      expect(digits(await kv(page, '회당').locator('[data-testid="kv-v"]').innerText())).toBe(500)
      await expect(kv(page, '회당')).toContainText('마지막 회차 ₩501')
      // two plain rounds are left (the 3rd and the 4th): the 3rd is the per-round amount, the 4th is the last
      await openInst(page, four)
      expect(digits(await kv(page, '회당').locator('[data-testid="kv-v"]').innerText())).toBe(500)
      await expect(kv(page, '회당')).toContainText('마지막 회차 ₩501')
      await expect(kv(page, '회당')).toContainText('고친 회차 2개')
    },
  )
})

test('(S-4, A-25, review 8, W-7) a first date set a year on: the later billing dates still move off a holiday of that year', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const before = (await state(request)).settings as unknown as Record<string, unknown>
  let setId = ''
  try {
    // billing day 16, a billing date on a closed day moves to the next business day, and 2027-12-16 (a Thursday) is a holiday
    expect(
      (
        await api(request, 'PUT', '/api/settings', {
          ...before,
          billingDay: 16,
          billingShift: 'after',
        })
      ).status,
    ).toBe(200)
    const made = await api(request, 'POST', '/api/holiday-sets', {
      name: `${EDM}-hol`,
      enabled: true,
      builtin: null,
      rules: [{ name: `${EDM}-day`, rdate: ['2027-12-16'] }],
    })
    expect(made.status).toBe(201)
    setId = (made.json as { id: string }).id
    await page.goto('/spend/inst')
    await page.reload()
    await page.getByRole('button', { name: '할부 추가', exact: true }).click()
    const s = sheet(page, '할부 추가')
    await fillBought(s, `${EDM}-hol`, '300000', '2026-11-10')
    await next(s)
    await expect(
      grp(s, '할부 개월').getByRole('button', { name: '3개월', exact: true }),
    ).toBeVisible()
    await grp(s, '할부 개월').getByRole('button', { name: '3개월', exact: true }).click()
    await fillDate(fld(s, '첫 청구일'), '2027-11-16')
    await next(s)
    await expect(planRows(s)).toHaveCount(3)
    await expect(planRows(s).nth(0)).toContainText('2027-11-16')
    await expect(planRows(s).nth(1)).toContainText('2027-12-17') // not the 16th, a holiday
    await saveSheet(page, '할부 추가')
    const got = await byName(request, 'hol')
    expect(got.rounds.map((r) => r.date).slice(0, 2)).toEqual(['2027-11-16', '2027-12-17'])
  } finally {
    if (setId) await api(request, 'DELETE', `/api/holiday-sets/${setId}`)
    await api(request, 'PUT', '/api/settings', before)
    await cleanEd(request)
    expect(
      (
        (await api(request, 'GET', '/api/state')).json as { holidaySets: { id: string }[] }
      ).holidaySets.some((h) => h.id === setId),
      'the test holiday set is removed',
    ).toBe(false)
  }
})
