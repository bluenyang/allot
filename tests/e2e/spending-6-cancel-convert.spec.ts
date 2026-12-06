import { expect, test } from '@playwright/test'

import { choose, saveSheet, sheet } from './helpers'
import {
  MARK,
  api,
  thisYm,
  lump,
  withSpendings,
  card,
  big,
  gCards,
  firstWon,
  ymAdd,
  type R,
  instBody,
  listItem,
  openInst,
  seg,
  EDM,
  byName,
  cleanEd,
  grp,
  next,
  planRows,
  ask,
} from './spending-helpers'

test('(S-5, S-6, review 13, W-7) a lump sum is cancelled and resumed from its editor: 취소 on the tab, out of the month card and the method card', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const name = `${EDM}-cx`
  const row = () => page.locator('table[data-testid="sptbl"] tbody tr').filter({ hasText: name })
  const edit = async (pick: '취소' | '남음') => {
    await page.getByRole('button', { name: `${name} 수정` }).click()
    const s = sheet(page, `지출 수정 · ${name}`)
    await next(s)
    await next(s)
    await grp(s, '상태').getByRole('button', { name: pick, exact: true }).click()
    if (pick === '취소') await expect(s.getByText('반영 안 함')).toBeVisible()
    await saveSheet(page, `지출 수정 · ${name}`)
  }
  try {
    await page.goto('/spend/general')
    await expect(card(page)).toBeVisible()
    const out0 = await big(page, 0)
    const k0 = firstWon(await gCards(page).nth(2).locator('[data-testid="spkv"]').innerText())
    expect(
      (await api(request, 'POST', '/api/spendings', lump(name, 55_000, 'salary'))).status,
    ).toBe(201)
    await page.reload()
    await expect(card(page)).toBeVisible()
    expect(await big(page, 0)).toBe(out0 + 55_000)
    expect(firstWon(await gCards(page).nth(2).locator('[data-testid="spkv"]').innerText())).toBe(
      k0 + 55_000,
    )

    await edit('취소')
    const got = await byName(request, 'cx')
    expect(got.cancelled).toBe(true)
    expect(got.rounds).toHaveLength(1)
    expect(got.rounds[0]).toMatchObject({ amount: 55_000, state: 'left', edited: false })
    await expect(row()).toContainText('취소')
    await expect(row()).toContainText('반영 안 함')
    expect(await big(page, 0), 'the month card drops it').toBe(out0)
    expect(
      firstWon(await gCards(page).nth(2).locator('[data-testid="spkv"]').innerText()),
      'the method card leaves it out',
    ).toBe(k0)

    await edit('남음')
    expect((await byName(request, 'cx')).cancelled).toBe(false)
    await expect(row()).not.toContainText('취소')
    expect(await big(page, 0)).toBe(out0 + 55_000)
  } finally {
    await cleanEd(request)
  }
})

test('(S-5, S-6, A-38, review 14, W-7) cancelling a paid lump means refunded: the round is left, it stays so when the amount changes, 냄 counts it again', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const name = `${EDM}-rf`
  const row = () => page.locator('table[data-testid="sptbl"] tbody tr').filter({ hasText: name })
  const open = async () => {
    await page.getByRole('button', { name: `${name} 수정` }).click()
    return sheet(page, `지출 수정 · ${name}`)
  }
  try {
    await page.goto('/spend/general')
    await expect(card(page)).toBeVisible()
    const out0 = await big(page, 0)
    const body = lump(name, 40_000, 'salary')
    expect(
      (
        await api(request, 'POST', '/api/spendings', {
          ...body,
          rounds: [{ ...body.rounds[0]!, state: 'paid' }],
        })
      ).status,
    ).toBe(201)
    await page.reload()
    await expect(card(page)).toBeVisible()
    expect(await big(page, 0), 'a paid round counts').toBe(out0 + 40_000)

    // 취소: refunded or not paid → cancelled and left, "반영 안 함", out of the month card
    let s = await open()
    await next(s)
    await next(s)
    await expect(grp(s, '상태').getByRole('button', { name: '냄', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await grp(s, '상태').getByRole('button', { name: '취소', exact: true }).click()
    await expect(s.getByText('반영 안 함')).toBeVisible()
    await saveSheet(page, `지출 수정 · ${name}`)
    let got = await byName(request, 'rf')
    expect(got.cancelled).toBe(true)
    expect(got.rounds[0]).toMatchObject({ state: 'left', amount: 40_000 })
    await expect(row()).toContainText('반영 안 함')
    expect(await big(page, 0), 'the month card drops it').toBe(out0)

    // a new amount works the rounds out again; no warning about paid rounds; still cancelled and left
    s = await open()
    await s.locator('#sp-amount').fill('45000')
    await next(s)
    await next(s)
    await expect(grp(s, '상태').getByRole('button', { name: '취소', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(s.getByTestId('sp-replan')).toHaveCount(0)
    await saveSheet(page, `지출 수정 · ${name}`)
    got = await byName(request, 'rf')
    expect(got.cancelled).toBe(true)
    expect(got.rounds).toHaveLength(1)
    expect(got.rounds[0]).toMatchObject({ state: 'left', amount: 45_000 })
    expect(await big(page, 0)).toBe(out0)

    // 냄: counted again
    s = await open()
    await next(s)
    await next(s)
    await grp(s, '상태').getByRole('button', { name: '냄', exact: true }).click()
    await saveSheet(page, `지출 수정 · ${name}`)
    got = await byName(request, 'rf')
    expect(got.cancelled).toBe(false)
    expect(got.rounds[0]).toMatchObject({ state: 'paid', amount: 45_000 })
    expect(await big(page, 0)).toBe(out0 + 45_000)
  } finally {
    await cleanEd(request)
  }
})

test('(S-4, A-39, review 15, W-7) an installment with a paid round made a lump sum asks first; cancelling the question saves nothing; confirming follows the rule', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const name = `${EDM}-tl`
  const ym = ymAdd(thisYm(), 1)
  const orig: R[] = [
    { no: 1, date: `${ym}-16`, amount: 100_000, state: 'paid', edited: false },
    { no: 2, date: `${ymAdd(ym, 1)}-16`, amount: 100_000, state: 'left', edited: false },
    { no: 3, date: `${ymAdd(ym, 2)}-16`, amount: 100_000, state: 'left', edited: false },
  ]
  try {
    expect(
      (
        await api(
          request,
          'POST',
          '/api/spendings',
          instBody(name, {
            how: 'installment',
            payBy: 'card',
            amount: 300_000,
            count: 3,
            rounds: orig,
          }),
        )
      ).status,
    ).toBe(201)
    await page.goto('/spend/inst')
    await listItem(page, name)
      .getByRole('button', { name: `${name} 수정` })
      .first()
      .click()
    const s = sheet(page, `할부 수정 · ${name}`)
    await next(s)
    await grp(s, '내는 방식').getByRole('button', { name: '일시불', exact: true }).click()
    await next(s)
    await expect(s.getByTestId('sp-replan')).toContainText('냄 1개')
    await expect(planRows(s)).toHaveCount(1)
    await expect(planRows(s).first()).toContainText('남음')
    await expect(grp(s, '상태').getByRole('button', { name: '남음', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    ) // not every round was paid
    await s.getByRole('button', { name: '저장', exact: true }).click()
    const q = ask(page)
    await expect(q).toHaveAccessibleName('회차를 다시 계산할까요?')
    await q.getByRole('button', { name: '취소', exact: true }).click()
    await expect(s).toBeVisible()
    const kept = await byName(request, 'tl')
    expect(kept.how).toBe('installment')
    expect(kept.rounds).toEqual(orig)
    await s.getByRole('button', { name: '저장', exact: true }).click()
    await ask(page).getByRole('button', { name: '다시 계산하고 저장', exact: true }).click()
    await expect(s).toBeHidden()
    const lumped = await byName(request, 'tl')
    expect(lumped).toMatchObject({ how: 'lump', count: 1, cancelled: false })
    expect(lumped.rounds).toHaveLength(1)
    expect(lumped.rounds[0]).toMatchObject({ amount: 300_000, state: 'left', edited: false })

    // every round paid → the lump sum is paid
    const all = orig.map((r) => ({ ...r, state: 'paid' as const }))
    expect(
      (
        await api(request, 'PUT', `/api/spendings/${lumped.id}`, {
          ...instBody(name, {
            how: 'installment',
            payBy: 'card',
            amount: 300_000,
            count: 3,
            rounds: all,
          }),
        })
      ).status,
    ).toBe(200)
    await page.reload()
    await seg(page).getByRole('button', { name: /^전체/ }).click() // all paid is 완료, not 진행 중
    await listItem(page, name)
      .getByRole('button', { name: `${name} 수정` })
      .first()
      .click()
    const e = sheet(page, `할부 수정 · ${name}`)
    await next(e)
    await grp(e, '내는 방식').getByRole('button', { name: '일시불', exact: true }).click()
    await next(e)
    await expect(grp(e, '상태').getByRole('button', { name: '냄', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(planRows(e)).toHaveCount(1)
    await expect(planRows(e).first()).toContainText('냄')
    await expect(e.getByTestId('sp-replan')).toContainText('냄 3개')
    await e.getByRole('button', { name: '저장', exact: true }).click()
    await ask(page).getByRole('button', { name: '다시 계산하고 저장', exact: true }).click()
    await expect(e).toBeHidden()
    expect((await byName(request, 'tl')).rounds[0]).toMatchObject({
      state: 'paid',
      amount: 300_000,
    })

    // the other way: a paid lump sum made a 6-month installment keeps its round 1 paid, after asking
    await page.goto('/spend/general')
    await page.getByRole('button', { name: `${name} 수정` }).click()
    const g = sheet(page, `지출 수정 · ${name}`)
    await next(g)
    await grp(g, '내는 방식').getByRole('button', { name: '카드 할부', exact: true }).click()
    await next(g)
    await expect(g.getByTestId('sp-replan')).toContainText('냄 1개')
    await expect(planRows(g).first()).toContainText('냄')
    await expect(planRows(g).nth(1)).toContainText('남음')
    await g.getByRole('button', { name: '저장', exact: true }).click()
    await ask(page).getByRole('button', { name: '다시 계산하고 저장', exact: true }).click()
    await expect(g).toBeHidden()
    const back = await byName(request, 'tl')
    expect(back).toMatchObject({ how: 'installment', count: 6 })
    expect(back.rounds.map((r) => r.state)).toEqual([
      'paid',
      'left',
      'left',
      'left',
      'left',
      'left',
    ])
  } finally {
    await cleanEd(request)
  }
})

test('(S-4, A-40, review 16, W-7) six rounds with the last paid made a 3-payment split: the warning says the paid round is removed, and it is', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const name = `${EDM}-63`
  const ym = ymAdd(thisYm(), 1)
  const orig: R[] = [0, 1, 2, 3, 4, 5].map((k) => ({
    no: k + 1,
    date: `${ymAdd(ym, k)}-16`,
    amount: 50_000,
    state: k === 5 ? 'paid' : 'left',
    edited: false,
  }))
  try {
    expect(
      (
        await api(
          request,
          'POST',
          '/api/spendings',
          instBody(name, {
            how: 'installment',
            payBy: 'card',
            amount: 300_000,
            count: 6,
            rounds: orig,
          }),
        )
      ).status,
    ).toBe(201)
    await page.goto('/spend/inst')
    await listItem(page, name)
      .getByRole('button', { name: `${name} 수정` })
      .first()
      .click()
    const s = sheet(page, `할부 수정 · ${name}`)
    await next(s)
    await grp(s, '내는 방식').getByRole('button', { name: '나눠 내기', exact: true }).click()
    await grp(s, '나눠 낼 횟수').getByRole('button', { name: '3회', exact: true }).click()
    await choose(s.locator('#sp-pay'), { label: '급여 통장' })
    await next(s)
    const w = s.getByTestId('sp-replan')
    await expect(w).toContainText('냄 1개')
    await expect(planRows(s)).toHaveCount(3)
    await expect(planRows(s).locator('td:nth-child(4) > span:first-child')).toHaveText([
      '남음',
      '남음',
      '남음',
    ])
    await s.getByRole('button', { name: '저장', exact: true }).click()
    const q = ask(page)
    await expect(q).toContainText('냄 1개')
    await q.getByRole('button', { name: '다시 계산하고 저장', exact: true }).click()
    await expect(s).toBeHidden()
    const got = await byName(request, '63')
    expect(got).toMatchObject({ how: 'split', count: 3 })
    expect(got.rounds.map((r) => [r.no, r.state])).toEqual([
      [1, 'left'],
      [2, 'left'],
      [3, 'left'],
    ])
  } finally {
    await cleanEd(request)
  }
})

test('(S-4, A-41, review 17, W-7) three rounds with the first paid made six: the confirm names the paid round, the saved first round stays paid', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const name = `${EDM}-36`
  const ym = ymAdd(thisYm(), 1)
  const orig: R[] = [0, 1, 2].map((k) => ({
    no: k + 1,
    date: `${ymAdd(ym, k)}-16`,
    amount: 100_000,
    state: k === 0 ? 'paid' : 'left',
    edited: false,
  }))
  try {
    expect(
      (
        await api(
          request,
          'POST',
          '/api/spendings',
          instBody(name, {
            how: 'installment',
            payBy: 'card',
            amount: 300_000,
            count: 3,
            rounds: orig,
          }),
        )
      ).status,
    ).toBe(201)
    await page.goto('/spend/inst')
    await listItem(page, name)
      .getByRole('button', { name: `${name} 수정` })
      .first()
      .click()
    const s = sheet(page, `할부 수정 · ${name}`)
    await next(s)
    await grp(s, '할부 개월').getByRole('button', { name: '6개월', exact: true }).click()
    await next(s)
    await expect(s.getByTestId('sp-replan')).toContainText('냄 1개')
    await expect(planRows(s).locator('td:nth-child(4) > span:first-child')).toHaveText([
      '냄',
      '남음',
      '남음',
      '남음',
      '남음',
      '남음',
    ])
    await s.getByRole('button', { name: '저장', exact: true }).click()
    await expect(ask(page)).toContainText('냄 1개')
    await ask(page).getByRole('button', { name: '다시 계산하고 저장', exact: true }).click()
    await expect(s).toBeHidden()
    const got = await byName(request, '36')
    expect(got.count).toBe(6)
    expect(got.rounds.map((r) => r.state)).toEqual(['paid', 'left', 'left', 'left', 'left', 'left'])
  } finally {
    await cleanEd(request)
  }
})

test('(spec 011 S-4) the 할부 detail: each round of the rounds table is one table row on one line (the global .row grid stays off it)', async ({
  page,
  request,
}) => {
  const name = `${MARK}-rt`
  const m = (n: number) =>
    `${thisYm().slice(0, 4)}-${String(((Number(thisYm().slice(5, 7)) - 1 + n) % 12) + 1).padStart(2, '0')}`
  const body = {
    name,
    note: '',
    category: '생활',
    bought: `${thisYm()}-05`,
    amount: 300_000,
    currency: 'KRW',
    fxRate: null,
    fxBuffer: null,
    how: 'installment',
    payBy: 'card',
    count: 3,
    fee: 0,
    interval: null,
    cancelled: false,
    rounds: [1, 2, 3].map((no) => ({
      no,
      date: `${m(no)}-14`,
      amount: 100_000,
      state: 'left',
      edited: false,
    })),
  }
  await withSpendings(request, [body], async () => {
    await page.goto('/spend/inst')
    await openInst(page, name)
    const rows = page.locator('[data-testid="spdet"] [data-testid="sptbl"] tbody tr')
    await expect(rows).toHaveCount(3)
    for (let i = 0; i < 3; i++) {
      const row = rows.nth(i)
      expect(await row.evaluate((el) => getComputedStyle(el).display)).toBe('table-row')
      const ys = await row
        .locator('td')
        .evaluateAll((tds) => tds.map((td) => Math.round(td.getBoundingClientRect().top)))
      expect(new Set(ys).size, `round ${i + 1}: every cell on one line (${ys.join(',')})`).toBe(1)
    }
  })
})
