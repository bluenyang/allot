// spec 019 (0.1.10-rc.2) V-5: what the Money flow screen must keep — every row of S-12's table at its new place, saved
// and read back from the server. The first two tests (W-7, W-8) check the regular transfer editor and the salary's
// account (since W-9 on 돈의 흐름's 통장·카드 and 분배 설정 tabs): a transfer is made in the editor, read back, shown in both
// accounts' sheets, changed and deleted; the account delete says how many transfers go with it; 월급 받는 통장 is saved,
// read back, kept by a save of another field and cleared. The W-9 tests below take S-12's rows one by one.
// Every row made here carries the run mark and is removed by id in `finally`; the settings are put back.
// It changes the settings, so it runs only on a throwaway server (:15174, or :15184 of scripts/test-server/disposable.sh
// started with STATIC_DIR=dist).
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { MARK as RUN, choose, clearMonth, deleteInSheet, fillMonth, readMonth, saveSheet, sheet } from './helpers'
import { box, closeBox, editPhase, editTarget, flow, flowMonth, node, openNode, openSplit, openTarget, payBox, reflow, targetAmount } from './flow-helpers'

const THROWAWAY = ['http://127.0.0.1:15174', 'http://127.0.0.1:15184']
if (!THROWAWAY.includes(process.env.BASE ?? '')) throw new Error(`flow-parity.spec runs only against ${THROWAWAY.join(' or ')} (BASE=${process.env.BASE ?? 'unset'})`)

const MARK = `${RUN}-fp`

async function api(request: APIRequestContext, method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, data?: unknown) {
  const base = test.info().project.use.baseURL!
  const r = await request.fetch(path, { method, data, headers: { origin: base } })
  return { status: r.status(), json: await r.json().catch(() => null) }
}
type Transfer = { id: string; name: string; fromAccountId: string; toAccountId: string; amount: number; day: number; fromYm: string; stopYm: string | null; shift: string }
type Phase = { id: string; label: string; name: string; from: string; to: string | null; amounts: Record<string, number>; note: string }
type Target = { id: string; name: string; kind: string; note?: string; accountId?: string | null }
type State = {
  settings: Record<string, unknown> & { payAccountId?: string | null; netPay: number; subRound: number }; accounts: { id: string; name: string; role: string; inflow: string; outflow: string; bank?: string; buffer?: number }[]
  transfers: Transfer[]; phases: Phase[]; targets: Target[]; monthAdjusts: { id: string; ym: string; targetId: string; amount: number; reason?: string }[]
  remainderSplit: { id: string; name: string; ratio: number }[]; cards: { id: string; name: string; last4: string; accountId: string | null; billingDay: number | null }[]
}
const state = async (request: APIRequestContext) => (await api(request, 'GET', '/api/state')).json as State
const ACC = (name: string) => ({ name, role: '', inflow: '', outflow: '' })

async function accountsTab(page: Page) {
  await flow(page, '통장·카드')
  await expect(page.getByTestId('accounts-table')).toBeVisible()
}
async function settingsTab(page: Page) {
  await flow(page, '분배 설정')
}

test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: 1440, height: 900 }) })

test.describe.serial('W-7 regular transfers, W-8 the salary\'s account', () => {
  test('(S-8, S-9) a transfer made in the editor is saved, shown on both accounts, changed, and counted in the account delete', async ({ page, request }) => {
    const from = `${MARK} from`
    const to = `${MARK} to`
    const ids: string[] = []
    try {
      for (const n of [from, to]) {
        const r = await api(request, 'POST', '/api/accounts', ACC(n))
        expect(r.status).toBe(201)
        ids.push(r.json.id)
      }
      await accountsTab(page)
      await page.getByTestId('add-transfer').click()
      const ed = sheet(page, '정기 이체 추가')
      await ed.getByLabel('이름').fill(`${MARK} move`)
      await choose(ed.locator('#tr-from'), { label: from })
      await choose(ed.locator('#tr-to'), { label: to })
      await ed.locator('#tr-amount').fill('150000')
      await choose(ed.locator('#tr-day'), { label: '매달 31일' })
      await saveSheet(page, '정기 이체 추가')
      const saved = (await state(request)).transfers.find((x) => x.name === `${MARK} move`)!
      expect(saved).toMatchObject({ fromAccountId: ids[0], toAccountId: ids[1], amount: 150_000, day: 31, stopYm: null, shift: 'none' })

      // both sheets list it: one sends, the other gets
      await page.getByTestId('accounts-table').locator('tbody tr', { hasText: from }).click()
      const out = sheet(page, from).getByTestId('account-transfers').locator('tbody tr')
      await expect(out).toHaveCount(1)
      await expect(out.first()).toHaveAttribute('data-dir', 'out')
      await expect(out.first()).toContainText(`${MARK} move`)
      await expect(out.first()).toContainText('150,000')
      // edit it from the sheet: the amount changes, the rest stays
      await out.first().click()
      const ed2 = sheet(page, '정기 이체 수정')
      await ed2.locator('#tr-amount').fill('90000')
      await saveSheet(page, '정기 이체 수정')
      expect((await state(request)).transfers.find((x) => x.id === saved.id)).toMatchObject({ amount: 90_000, day: 31, fromAccountId: ids[0], toAccountId: ids[1] })
      await expect(sheet(page, from).getByTestId('account-transfers').locator('tbody tr').first()).toContainText('90,000')
      await sheet(page, from).getByRole('button', { name: '닫기', exact: true }).first().click()
      await page.getByTestId('accounts-table').locator('tbody tr', { hasText: to }).click()
      await expect(sheet(page, to).getByTestId('account-transfers').locator('tbody tr').first()).toHaveAttribute('data-dir', 'in')
      await sheet(page, to).getByRole('button', { name: '닫기', exact: true }).first().click()

      // the delete question of the account says the transfer goes with it; cancelled, nothing is deleted
      await page.getByTestId('accounts-table').locator('tbody tr', { hasText: from }).getByRole('button', { name: /수정/ }).click()
      const accEd = sheet(page, /통장 수정/)
      await accEd.getByRole('button', { name: '삭제', exact: true }).click()
      const ask = page.getByRole('alertdialog')
      await expect(ask.getByTestId('delete-note')).toHaveText('이 통장의 정기 이체 1건도 함께 지워져요.')
      await ask.getByRole('button', { name: '취소', exact: true }).click()
      await expect(ask).toBeHidden()
      expect((await state(request)).transfers.some((x) => x.id === saved.id)).toBe(true)
    } finally {
      for (const id of ids) await api(request, 'DELETE', `/api/accounts/${id}`)
      const left = (await state(request)).transfers.filter((x) => x.name.startsWith(MARK))
      expect(left, 'deleting the accounts deleted the transfers').toEqual([])
    }
  })

  test('(S-9, S-10) 월급 받는 통장 is saved, read back, kept by a save of another field, and cleared', async ({ page, request }) => {
    const s0 = (await state(request)).settings
    const r = await api(request, 'POST', '/api/accounts', ACC(`${MARK} salary`))
    expect(r.status).toBe(201)
    const id = r.json.id as string
    const form = page.getByRole('form', { name: '분배 설정' })
    try {
      await settingsTab(page)
      await choose(form.locator('#st-payacc'), { label: `${MARK} salary` })
      await form.getByRole('button', { name: '저장', exact: true }).click()
      await expect.poll(async () => (await state(request)).settings.payAccountId).toBe(id)
      // after a reload the select shows it; a save of the net pay alone keeps it
      await settingsTab(page)
      await expect(form.locator('#st-payacc')).toContainText(`${MARK} salary`)
      await form.locator('#st-pay').fill(String(s0.netPay + 1000))
      await form.getByRole('button', { name: '저장', exact: true }).click()
      await expect.poll(async () => (await state(request)).settings.netPay).toBe(s0.netPay + 1000)
      expect((await state(request)).settings.payAccountId).toBe(id)
      // none again
      await choose(form.locator('#st-payacc'), { label: '정하지 않음(이름 없는 급여 통장)' })
      await form.getByRole('button', { name: '저장', exact: true }).click()
      await expect.poll(async () => (await state(request)).settings.payAccountId).toBe(null)
    } finally {
      expect((await api(request, 'PUT', '/api/settings', { ...s0, payAccountId: s0.payAccountId ?? null })).status).toBe(200)
      await api(request, 'DELETE', `/api/accounts/${id}`)
    }
  })
})

// ---------- W-9: S-12's table, row by row ----------
const won = (s: string | null) => Number(s!.replace(/[^0-9−-]/g, '').replace('−', '-'))

test.describe.serial('W-9 every input of 월급 분배 at its place on 돈의 흐름 (S-12, V-5)', () => {
  test('(S-12 row 2) 구간: any start month, no end, an end month and that end cleared again are saved and read back; the box lists it', async ({ page, request }) => {
    const st = await state(request)
    const open = st.phases.filter((p) => p.to === null)
    const name = `${MARK} phase`
    try {
      // an open-ended phase would overlap: close it before 2093 for this test (put back in finally)
      for (const p of open) expect((await api(request, 'PUT', `/api/phases/${p.id}`, { ...p, to: '2092-12' })).status).toBe(200)
      await flow(page)
      await box(page).getByTestId('add-phase').click()
      const add = sheet(page, '구간 추가')
      await add.getByLabel('이름').fill(name)
      await fillMonth(add.getByRole('group', { name: '시작 월', exact: true }), '2093-04')
      expect(await readMonth(add.getByRole('group', { name: '끝 월 (비우면 계속)', exact: true })), 'no end by default').toBe('')
      await add.getByLabel('메모').fill('memo-1')
      await saveSheet(page, '구간 추가')
      let saved = (await state(request)).phases.find((p) => p.name === name)!
      expect(saved).toMatchObject({ from: '2093-04', to: null, note: 'memo-1' })
      // read back on the screen: the box's list and the editor
      await reflow(page)
      await expect(box(page).getByTestId('phase-row').filter({ hasText: name })).toContainText('2093.04 ~ 계속')
      await editPhase(page, name)
      let e = sheet(page, '구간 수정')
      expect(await readMonth(e.getByRole('group', { name: '시작 월', exact: true }))).toBe('2093-04')
      await fillMonth(e.getByRole('group', { name: '끝 월 (비우면 계속)', exact: true }), '2093-08')
      await saveSheet(page, '구간 수정')
      expect((await state(request)).phases.find((p) => p.id === saved.id)!.to).toBe('2093-08')
      // the phase's box: its first month, its amounts and its own split; the chip in the head on its months
      await expect(box(page)).toContainText('2093.04 ~ 2093.08')
      await box(page).getByRole('button', { name: '2093.04 흐름 보기' }).click()
      expect(await readMonth(flowMonth(page))).toBe('2093-04')
      await expect(page.getByTestId('phase-chip')).toContainText(name)
      // the end cleared = no end (null), not the old end
      await editPhase(page, name)
      e = sheet(page, '구간 수정')
      await clearMonth(e.getByRole('group', { name: '끝 월 (비우면 계속)', exact: true }))
      await saveSheet(page, '구간 수정')
      saved = (await state(request)).phases.find((p) => p.id === saved.id)!
      expect(saved.to).toBeNull()
      expect(saved.label, 'the stored label is sent back as it was').toBe('')
      await editPhase(page, name)
      await deleteInSheet(page, '구간 수정')
      expect((await state(request)).phases.some((p) => p.name === name)).toBe(false)
    } finally {
      for (const p of (await state(request)).phases.filter((x) => x.name === name)) await api(request, 'DELETE', `/api/phases/${p.id}`)
      for (const p of open) await api(request, 'PUT', `/api/phases/${p.id}`, p)
    }
  })

  test('(S-12 row 1, 통장 연결) 대상: name, kind, account and memo in the big dialog; 통장 고르기 links one target; 통장 연결 (all) on the 통장·카드 tab', async ({ page, request }) => {
    test.slow() // W-20: two more account deletes and reloads (S-34) than before
    const acc = await api(request, 'POST', '/api/accounts', ACC(`${MARK} tgacc`))
    expect(acc.status).toBe(201)
    const accId = acc.json.id as string
    // W-20 (spec 019 S-34): a target is saved with an account; one loses it only when its account is deleted (never
    // refused) — so the test links it to a throwaway account and deletes that account to get an unlinked target
    const gone = async (n: string) => (await api(request, 'POST', '/api/accounts', ACC(`${MARK} ${n}`))).json.id as string
    const name = `${MARK} target`
    try {
      const temp1 = await gone('tgtemp1')
      const temp2 = await gone('tgtemp2') // made now, so the screen's list has it (the store is read on the page load)
      await flow(page)
      await page.getByTestId('add-target').click()
      const add = sheet(page, '분배 대상 추가')
      await add.locator('#tg-name').fill(name) // W-18: by id — '이름' alone also finds the label '이름표'
      // W-18 (S-25, S-26): the label 기타 and the mode 고정 (a new target's) — was the kind '구간별 고정'
      await choose(add.locator('#tg-kind'), { label: '기타' })
      await expect(add.getByTestId('target-mode').getByRole('button', { name: '고정', exact: true })).toHaveAttribute('aria-pressed', 'true')
      await choose(add.locator('#tg-acc'), temp1)
      await add.locator('#tg-note').fill('t-memo')
      await saveSheet(page, '분배 대상 추가')
      let tg = (await state(request)).targets.find((x) => x.name === name)!
      expect(tg).toMatchObject({ kind: 'fixed', note: 't-memo', accountId: temp1 })
      expect((await api(request, 'DELETE', `/api/accounts/${temp1}`)).status).toBe(204)
      expect((await state(request)).targets.find((x) => x.id === tg.id)!.accountId).toBeNull()
      // no account and no amount yet: nothing this month (spec 019 S-17) — no card and no 할 일; its box (from 이번 달에
      // 없음) has 통장 고르기
      await reflow(page)
      await expect(page.locator(`.dcanvas [data-node="t:${tg.id}"]`)).toHaveCount(0)
      await expect(box(page).getByTestId('todo-unlinked').filter({ hasText: name })).toHaveCount(0)
      await openTarget(page, name)
      await box(page).getByRole('button', { name: '통장 고르기' }).click()
      const pick = sheet(page, `${name} · 통장 고르기`)
      await pick.getByRole('radio', { name: new RegExp(`${MARK} tgacc`) }).click()
      await saveSheet(page, `${name} · 통장 고르기`, '연결')
      tg = (await state(request)).targets.find((x) => x.id === tg.id)!
      expect(tg.accountId).toBe(accId)
      // the box reads it back: the account, the kind, the memo (still nothing this month: from 이번 달에 없음)
      await reflow(page)
      await openTarget(page, name)
      await expect(box(page)).toContainText(`${MARK} tgacc`)
      await expect(box(page)).toContainText('기타 · 고정') // W-18: was '구간별 고정'
      await expect(box(page)).toContainText('t-memo')
      // the big dialog reads every field back; '연결 안 함' cannot be chosen (S-34: was saved as no account)
      await editTarget(page, name)
      const ed = sheet(page, '분배 대상 수정')
      await expect(ed.locator('#tg-name')).toHaveValue(name)
      await expect(ed.locator('#tg-kind')).toHaveText('기타') // W-18: was '구간별 고정'
      await expect(ed.getByTestId('target-mode').getByRole('button', { name: '고정', exact: true })).toHaveAttribute('aria-pressed', 'true')
      await expect(ed.locator('#tg-acc')).toHaveText(`${MARK} tgacc`)
      await ed.locator('#tg-acc').click()
      await expect(page.locator('.sel-o[data-disabled]').filter({ hasText: '연결 안 함' })).toHaveCount(1)
      await page.keyboard.press('Escape')
      await choose(ed.locator('#tg-acc'), temp2)
      await saveSheet(page, '분배 대상 수정')
      expect((await api(request, 'DELETE', `/api/accounts/${temp2}`)).status).toBe(204)
      expect((await state(request)).targets.find((x) => x.id === tg.id)!.accountId).toBeNull()
      // 통장 연결 (every target at once) on the 통장·카드 tab
      await reflow(page)
      await page.getByRole('tab', { name: '통장·카드' }).click()
      await page.getByTestId('unlinked-targets').getByRole('button', { name: '통장 연결' }).click()
      const lk = sheet(page, '통장 연결')
      await choose(lk.locator(`#lk-${tg.id}`), accId)
      await saveSheet(page, '통장 연결')
      expect((await state(request)).targets.find((x) => x.id === tg.id)!.accountId).toBe(accId)
      await editTarget(page, name)
      await deleteInSheet(page, '분배 대상 수정')
      expect((await state(request)).targets.some((x) => x.id === tg.id)).toBe(false)
    } finally {
      for (const x of (await state(request)).targets.filter((t) => t.name === name)) await api(request, 'DELETE', `/api/targets/${x.id}`)
      for (const a of (await state(request)).accounts.filter((x) => x.name.startsWith(`${MARK} tgtemp`))) await api(request, 'DELETE', `/api/accounts/${a.id}`)
      await api(request, 'DELETE', `/api/accounts/${accId}`)
    }
  })

  test('(S-12 row 3) 이 달만 조정 from the box, the take-home tried on the screen only, 계산 보기', async ({ page, request }) => {
    const st = await state(request)
    const fixed = st.targets.find((x) => x.kind === 'fixed' && st.phases.some((p) => p.amounts[x.id]))
    test.skip(!fixed, 'a fixed target with a phase amount (seed)')
    const mine = async () => (await state(request)).monthAdjusts.filter((a) => a.targetId === fixed!.id)
    try {
      await flow(page)
      const ym = await readMonth(flowMonth(page))
      // the seed's fixed target has no account: money kept in the pay account, read from the pay card's box (spec 019 S-18)
      const before = (await targetAmount(page, fixed!.name))!
      await openTarget(page, fixed!.name)
      await box(page).getByRole('button', { name: `${fixed!.name} 조정` }).click()
      const s = sheet(page, `금액 조정 · ${fixed!.name}`)
      await s.locator('#ad-amount').fill(String(before + 12_000))
      await saveSheet(page, `금액 조정 · ${fixed!.name}`, '적용')
      expect(await mine()).toMatchObject([{ ym, amount: before + 12_000 }])
      await reflow(page)
      expect(await targetAmount(page, fixed!.name)).toBe(before + 12_000)
      await openTarget(page, fixed!.name)
      await expect(box(page)).toContainText('조정됨 · 이번 달만')
      await expect(box(page).locator('s.was')).toContainText(before.toLocaleString('en-US'))

      // 실수령 시뮬레이션: tried, never saved, and put back
      const pb = await payBox(page)
      await pb.getByRole('button', { name: '실수령 수정' }).click()
      await sheet(page, '실수령 시뮬레이션').getByLabel('시뮬레이션 실수령').fill('9999000')
      await sheet(page, '실수령 시뮬레이션').getByRole('button', { name: '적용' }).click()
      await expect(page.getByTestId('kpi-in')).toContainText('9,999,000')
      await expect(page.getByTestId('pay-temp')).toBeVisible()
      expect((await state(request)).settings.netPay).toBe(st.settings.netPay)
      await pb.getByRole('button', { name: '계산 보기' }).click()
      await expect(page.getByRole('alertdialog')).toContainText('9,999,000')
      await page.keyboard.press('Escape')
      await reflow(page)
      await expect(page.getByTestId('pay-temp')).toHaveCount(0)
    } finally {
      for (const a of await mine()) if (!st.monthAdjusts.some((x) => x.id === a.id)) await api(request, 'DELETE', `/api/month-adjusts/${a.id}`)
    }
  })

  test('(S-12 rows 5, 7, 9) 여유 나누기 keeps 0.3333; 통장 두 단계 추가 from the head; a card on the 통장·카드 tab', async ({ page, request }) => {
    const sp = await api(request, 'POST', '/api/remainder-split', { name: `${MARK} third`, code: 'T', ratio: 0.3333 })
    expect(sp.status).toBe(201)
    const accName = `${MARK} head`
    const cardName = `${MARK} card`
    try {
      await flow(page)
      await openSplit(page)
      await page.getByRole('row', { name: new RegExp(`${MARK} third`) }).click()
      const e = sheet(page, '여유 분배 수정')
      await e.locator('#rs-code').fill('T2')
      await saveSheet(page, '여유 분배 수정')
      expect((await state(request)).remainderSplit.find((x) => x.id === sp.json.id)).toMatchObject({ ratio: 0.3333 })

      // the account editor's two steps, from the head's + 통장
      await page.getByTestId('add-account').click()
      const a = sheet(page, '통장 추가')
      await a.locator('#ac-name').fill(accName)
      await a.locator('#ac-role').fill('직접 쓴 역할')
      await a.getByRole('button', { name: '다음', exact: true }).click()
      await a.locator('#ac-buffer').fill('70000')
      await saveSheet(page, '통장 추가')
      const acc = (await state(request)).accounts.find((x) => x.name === accName)!
      expect(acc).toMatchObject({ role: '직접 쓴 역할', buffer: 70_000 })
      await reflow(page, '통장·카드')
      await expect(page.getByTestId('accounts-table').locator('tbody tr', { hasText: accName })).toContainText('직접 쓴 역할')

      // a card: paying account and billing day
      await page.getByTestId('cards-table').getByRole('button', { name: '+ 카드 추가' }).click()
      const c = sheet(page, '카드 추가')
      await c.locator('#cd-name').fill(cardName)
      await choose(c.locator('#cd-acc'), acc.id)
      await choose(c.locator('#cd-day'), '7')
      await saveSheet(page, '카드 추가')
      expect((await state(request)).cards.find((x) => x.name === cardName)).toMatchObject({ accountId: acc.id, billingDay: 7 })
      await reflow(page, '통장·카드')
      await expect(page.getByTestId('cards-table').locator('tbody tr', { hasText: cardName })).toContainText(accName)
    } finally {
      await api(request, 'DELETE', `/api/remainder-split/${sp.json.id}`)
      const st = await state(request)
      for (const x of st.cards.filter((c) => c.name === cardName)) await api(request, 'DELETE', `/api/cards/${x.id}`)
      for (const x of st.accounts.filter((c) => c.name === accName)) await api(request, 'DELETE', `/api/accounts/${x.id}`)
    }
  })

  test('(S-12 row 10) 분배 설정: the rounding unit\'s five values (three usual, a stored other one, off) are saved and read back', async ({ page, request }) => {
    const s0 = (await state(request)).settings
    const form = page.getByRole('form', { name: '분배 설정' })
    const round = form.locator('#st-round')
    try {
      for (const [stored, label] of [[20_000, '₩20,000'], [1, '끄기']] as const) {
        expect((await api(request, 'PUT', '/api/settings', { ...s0, subRound: stored })).status).toBe(200)
        await settingsTab(page)
        await expect(round).toHaveText(label)
      }
      for (const [v, label] of [[10_000, '₩10,000'], [50_000, '₩50,000'], [100_000, '₩100,000'], [1, '끄기']] as const) {
        await choose(round, { label })
        await form.getByRole('button', { name: '저장', exact: true }).click()
        await expect.poll(async () => (await state(request)).settings.subRound).toBe(v)
        await settingsTab(page)
        await expect(round).toHaveText(label)
      }
    } finally {
      expect((await api(request, 'PUT', '/api/settings', s0)).status).toBe(200)
    }
  })

  test('(S-12 last row) /pay?tab=… comes to /flow: accounts → the 통장·카드 tab, sim and phases → the map; other keys stay', async ({ page }) => {
    await page.goto('/pay?tab=settings')
    await page.waitForURL(/\/flow/)
    await page.getByRole('tab', { name: '분배 설정' }).click() // a tab picked: the page stays on it until a link names one
    for (const [from, to, tab] of [['/pay?tab=accounts', '/flow?tab=accounts', '통장·카드'], ['/pay?tab=sim', '/flow', null], ['/pay?tab=phases', '/flow', null], ['/pay', '/flow', null], ['/pay?tab=accounts&x=1', '/flow?x=1&tab=accounts', '통장·카드']] as const) {
      await page.goto(from)
      await expect.poll(() => { const u = new URL(page.url()); return u.pathname + u.search }, from).toBe(to)
      await expect(page.getByRole('heading', { level: 1, name: '돈의 흐름' })).toBeVisible()
      await expect(page.locator('[data-node="pay"]')).toBeVisible()
      await expect(flowMonth(page)).toBeVisible()
      if (tab) await expect(page.getByRole('tab', { name: tab })).toHaveAttribute('aria-selected', 'true')
    }
  })

  test('(S-8 on the map, S-12 rows 4, 6) + 보내기 makes a transfer that is in the box\'s schedule; a paying account\'s bills and the pay account\'s card on the map', async ({ page, request }) => {
    const ids: string[] = []
    try {
      for (const n of [`${MARK} m-from`, `${MARK} m-to`]) ids.push((await api(request, 'POST', '/api/accounts', ACC(n))).json.id)
      await flow(page)
      await page.getByTestId('add-send').click()
      // since W-13 the head's '+ 보내기' opens 새로 보내기 (S-15): from another account it makes the same regular transfer
      const ed = sheet(page, '새로 보내기')
      await choose(ed.locator('#tr-from'), ids[0]!)
      await choose(ed.locator('#tr-to'), ids[1]!)
      await ed.getByLabel('이름').fill(`${MARK} send`)
      await ed.locator('#tr-amount').fill('33000')
      await saveSheet(page, '새로 보내기', '추가')
      expect((await state(request)).transfers.find((x) => x.name === `${MARK} send`)).toMatchObject({ amount: 33_000, fromAccountId: ids[0], toAccountId: ids[1] })
      const row = box(page).getByTestId('sched-transfer').filter({ hasText: `${MARK} m-from` })
      await expect(row).toContainText('33,000')
      await row.click()
      await expect(sheet(page, '정기 이체 수정')).toBeVisible()
      await sheet(page, '정기 이체 수정').getByRole('button', { name: '취소', exact: true }).click()
      // the pay card's box: what comes in, every target sent, the month's spending and the left over (the old 월별 시뮬레이션 table)
      const pb = await payBox(page)
      await expect(pb).toContainText('들어오는 돈')
      await expect(pb).toContainText('보내는 돈')
      await expect(pb).toContainText('보내고 남음')
      await expect(pb).toContainText('이 달 지출')
      await closeBox(page)
    } finally {
      for (const id of ids) await api(request, 'DELETE', `/api/accounts/${id}`)
    }
  })

  test('(S-12 row 3, 모자람 안내) the targets alone more than what comes in: the old wording and its advice, not the spending one (review rc2-r2 F-3)', async ({ page, request }) => {
    const st = await state(request)
    try {
      // a net pay of 0 in a month far ahead (no receipts, no spendings): what the targets send is more than what comes in
      expect((await api(request, 'PUT', '/api/settings', { ...st.settings, netPay: 0 })).status).toBe(200)
      await flow(page)
      await fillMonth(flowMonth(page), '2094-06')
      const todo = box(page).getByTestId('todo-short')
      await expect(todo).toBeVisible()
      await expect(todo).toContainText(/나가는 금액이 들어올 돈보다 ₩[\d,]+ 많아요\. 고정 금액이나 구독을 줄여야 해요\./)
      await expect(todo).not.toContainText('이 달 지출이')
    } finally {
      await api(request, 'PUT', '/api/settings', st.settings)
    }
  })
})

// spec 019 S-13 (W-10): the rows of the old 현황 that save, saved from their new places and read back from the server —
// 확인할 것 (add, tick, edit), 결제 추가 (from the 예정 tab into the spending editor) and AI 제안 (apply, undo, reject).
test.describe.serial('현황', () => {
  type Home = { checks: { id: string; text: string; done: boolean }[]; spendings: { id: string; name: string; amount: number }[]; subscriptions: { id: string; name: string }[] }
  const home = async (request: APIRequestContext) => (await api(request, 'GET', '/api/state')).json as Home
  const HM = `${MARK}-home`

  test('(S-13) 확인할 것: added with the tab\'s button, ticked and edited in place, read back', async ({ page, request }) => {
    try {
      await page.goto('/')
      await page.getByRole('tab', { name: /확인할 것/ }).click()
      await page.getByRole('button', { name: '확인할 것 추가' }).click()
      await sheet(page, '기록 추가').getByLabel('내용').fill(HM)
      await saveSheet(page, '기록 추가')
      expect((await home(request)).checks.find((c) => c.text === HM)).toMatchObject({ done: false })
      await page.getByRole('checkbox', { name: HM }).check()
      await expect.poll(async () => (await home(request)).checks.find((c) => c.text === HM)?.done).toBe(true)
      await page.getByRole('button', { name: `${HM} 수정` }).click()
      await sheet(page, '확인할 것 수정').getByLabel('내용').fill(`${HM}-2`)
      await saveSheet(page, '확인할 것 수정')
      expect((await home(request)).checks.find((c) => c.text === `${HM}-2`)).toMatchObject({ done: true })
      // the count of open ones under the list and on the tab
      await page.reload()
      await page.getByRole('tab', { name: /확인할 것/ }).click()
      await expect(page.getByRole('checkbox', { name: `${HM}-2` })).toBeChecked()
    } finally {
      for (const c of (await home(request)).checks.filter((x) => x.text.startsWith(HM))) await api(request, 'DELETE', `/api/checks/${c.id}`)
    }
  })

  test('(S-13) 결제 추가 on the 예정 tab opens the spending editor; what it saves is read back', async ({ page, request }) => {
    try {
      await page.goto('/')
      await page.getByRole('tab', { name: /예정/ }).click()
      await page.getByRole('link', { name: '결제 추가' }).click()
      await expect(page).toHaveURL(/\/spend\/general$/)
      const s = sheet(page, '지출 추가')
      await s.getByLabel('내용', { exact: true }).fill(`${HM}-pay`)
      await s.getByLabel('금액', { exact: true }).fill('12345')
      await s.getByRole('button', { name: '다음', exact: true }).click()
      await s.getByRole('button', { name: '다음', exact: true }).click()
      await saveSheet(page, '지출 추가')
      expect((await home(request)).spendings.find((x) => x.name === `${HM}-pay`)).toMatchObject({ amount: 12_345 })
      // 달력 on the same tab goes to the schedule
      await page.goto('/')
      await page.getByRole('tab', { name: /예정/ }).click()
      await expect(page.getByRole('link', { name: '달력' })).toHaveAttribute('href', '/events')
    } finally {
      for (const x of (await home(request)).spendings.filter((y) => y.name.startsWith(HM))) await api(request, 'DELETE', `/api/spendings/${x.id}`)
    }
  })

  test('(S-13) AI 제안: a proposal is applied and undone from the tab, another rejected; the data follows', async ({ page, request, baseURL }) => {
    const { makeKey, propose, SUB } = await import('./proposal-helpers')
    const key = await makeKey(request, 'ui', `${HM}-key`)
    try {
      const made = await propose(baseURL!, key)
      await page.goto('/')
      await page.getByRole('tab', { name: /AI 제안/ }).click()
      const card = page.locator(`[data-proposal="${made.proposalId as string}"]`)
      await expect(card).toContainText(`구독 추가 · ${SUB}`)
      await card.getByRole('button', { name: '확인하고 적용' }).click()
      await expect(card.locator('.pill', { hasText: '적용됨' })).toBeVisible()
      expect((await home(request)).subscriptions.some((x) => x.name === SUB)).toBe(true)
      await card.getByRole('button', { name: '되돌리기', exact: true }).click()
      await expect(card.locator('.pill', { hasText: '되돌림' })).toBeVisible()
      expect((await home(request)).subscriptions.some((x) => x.name === SUB)).toBe(false)
      const other = await propose(baseURL!, key)
      await page.reload()
      await page.getByRole('tab', { name: /AI 제안/ }).click()
      const card2 = page.locator(`[data-proposal="${other.proposalId as string}"]`)
      await card2.getByRole('button', { name: '거절' }).click()
      await expect(card2.locator('.pill', { hasText: '거절' })).toBeVisible()
      expect((await home(request)).subscriptions.some((x) => x.name === SUB)).toBe(false)
      await expect(card2.getByRole('link', { name: '자세히' })).toHaveCount(0)
    } finally {
      const props = (await (await request.get('/api/proposals?status=pending')).json()) as { id: string; keyName: string }[]
      for (const p of props.filter((x) => x.keyName.startsWith(HM))) await request.post(`/api/proposals/${p.id}/reject`)
      const keys = (await (await request.get('/api/keys')).json()) as { keys: { id: string; name: string }[] }
      for (const k of keys.keys.filter((x) => x.name.startsWith(HM))) await request.delete(`/api/keys/${k.id}`)
      const st = await home(request)
      for (const x of st.subscriptions.filter((y) => y.name.startsWith(RUN))) await request.delete(`/api/subscriptions/${x.id}`)
      for (const x of st.checks.filter((y) => y.text.startsWith(RUN))) await request.delete(`/api/checks/${x.id}`)
    }
  })
})

test.describe.serial('W-13 the reshaped editors keep every value (S-15, S-17, S-19)', () => {
  test('(S-17) the phase editor: a target with no amount in the phase is behind 이 구간에 넣기 and still takes and keeps its amount; a 나가는 만큼 target\'s saved amount stays', async ({ page, request }) => {
    const st = await state(request)
    const open = st.phases.filter((p) => p.to === null)
    const phaseName = `${MARK} p17`
    const ids: string[] = []
    try {
      for (const p of open) expect((await api(request, 'PUT', `/api/phases/${p.id}`, { ...p, to: '2092-12' })).status).toBe(200)
      // spec 019 S-34 (W-20): a target is linked to an account
      const toAcc = st.accounts.find((a) => a.id !== st.settings.payAccountId)?.id
      for (const n of ['a', 'b']) ids.push((await api(request, 'POST', '/api/targets', { name: `${MARK} t17${n}`, kind: 'fixed', accountId: toAcc })).json.id)
      // 'a' has an amount in the phase, 'b' none; 'b' then gets one through 이 구간에 넣기
      const ph = await api(request, 'POST', '/api/phases', { label: '', name: phaseName, from: '2093-04', to: null, amounts: { [ids[0]!]: 40_000 }, note: '' })
      expect(ph.status).toBe(201)
      await flow(page)
      await editPhase(page, phaseName)
      const e = sheet(page, '구간 수정')
      await expect(e.locator(`#ph-amt-${ids[0]}`)).toHaveValue('40,000')
      await expect(e.locator(`#ph-amt-${ids[1]}`)).toHaveCount(0)
      await e.getByTestId('phase-add').getByRole('button', { name: /이 구간에 넣기/ }).click()
      await e.getByRole('group', { name: '이 구간에 넣을 대상' }).getByRole('button', { name: `${MARK} t17b` }).click()
      await e.locator(`#ph-amt-${ids[1]}`).fill('25000')
      await saveSheet(page, '구간 수정')
      expect((await state(request)).phases.find((p) => p.id === ph.json.id)!.amounts).toMatchObject({ [ids[0]!]: 40_000, [ids[1]!]: 25_000 })
      // 'a' becomes 나가는 만큼 in its editor: the phase editor has no field for it, and a save keeps its saved amount
      await api(request, 'PUT', `/api/targets/${ids[0]}`, { name: `${MARK} t17a`, kind: 'fixed', amountMode: 'outgo' })
      await reflow(page)
      await editPhase(page, phaseName)
      const e2 = sheet(page, '구간 수정')
      await expect(e2.locator(`#ph-amt-${ids[0]}`)).toHaveCount(0)
      await e2.getByLabel('메모').fill('m17')
      await saveSheet(page, '구간 수정')
      expect((await state(request)).phases.find((p) => p.id === ph.json.id)).toMatchObject({ note: 'm17', amounts: { [ids[0]!]: 40_000, [ids[1]!]: 25_000 } })
    } finally {
      for (const p of (await state(request)).phases.filter((x) => x.name === phaseName)) await api(request, 'DELETE', `/api/phases/${p.id}`)
      for (const id of ids) await api(request, 'DELETE', `/api/targets/${id}`)
      for (const p of open) await api(request, 'PUT', `/api/phases/${p.id}`, p)
    }
  })

  test('(S-15, S-19) the target editor keeps name, kind, account and memo and adds the amount mode and the icon; the account editor adds the icon', async ({ page, request }) => {
    const acc = await api(request, 'POST', '/api/accounts', { ...ACC(`${MARK} acc19`), bank: 'b19', last4: '1234' })
    const name = `${MARK} t19`
    try {
      await flow(page)
      await page.getByTestId('add-target').click()
      const add = sheet(page, '분배 대상 추가')
      await add.locator('#tg-name').fill(name) // W-18: by id — '이름' alone also finds the label '이름표'
      await choose(add.locator('#tg-acc'), acc.json.id)
      await add.locator('#tg-note').fill('m19')
      await add.getByTestId('target-mode').getByRole('button', { name: '나가는 만큼' }).click()
      await add.getByTestId('icon-change').click()
      await page.getByRole('radio', { name: '여행' }).click()
      await saveSheet(page, '분배 대상 추가')
      const tg = (await state(request)).targets.find((x) => x.name === name) as Record<string, unknown>
      expect(tg).toMatchObject({ kind: 'fixed', accountId: acc.json.id, note: 'm19', amountMode: 'outgo', icon: 'plane' })
      // an old shape (no mode, no icon) saved from the editor keeps the kind's default look and 'amount'
      await api(request, 'PUT', `/api/targets/${tg.id}`, { name, kind: 'fixed', accountId: acc.json.id, note: 'm19', amountMode: 'amount', icon: null })
      await reflow(page, '통장·카드')
      await page.getByRole('button', { name: `통장 수정 · ${MARK} acc19` }).click()
      const ed = sheet(page, '통장 수정')
      await expect(ed.locator('#ac-bank')).toHaveValue('b19')
      await expect(ed.locator('#ac-last4')).toHaveValue('1234')
      await ed.getByTestId('icon-change').click()
      await page.getByRole('radio', { name: '적금' }).click()
      await ed.getByRole('button', { name: '다음', exact: true }).click()
      await saveSheet(page, '통장 수정')
      expect((await state(request)).accounts.find((a) => a.id === acc.json.id)).toMatchObject({ bank: 'b19', last4: '1234', icon: 'piggy' })
    } finally {
      for (const x of (await state(request)).targets.filter((y) => y.name === name)) await api(request, 'DELETE', `/api/targets/${x.id}`)
      await api(request, 'DELETE', `/api/accounts/${acc.json.id}`)
    }
  })
})

// rc2-12 item 4 (rc2-test2 screen 3): on the phone the target dialog is a bottom sheet and its 보내는 시작 달·멈춤 달
// fields are below its first screen — they must be reached by scrolling the sheet, chosen, saved and read back (S-16).
test('(rc2-12) 390: the target dialog\'s start and stop months are reached by scrolling the bottom sheet, saved and read back', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const st0 = await state(request)
  const now = new Date()
  const ymOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  const ym = ymOf(now)
  const stop = ymOf(new Date(now.getFullYear(), now.getMonth() + 3, 1))
  const ph = st0.phases.find((p) => p.from <= ym && (p.to === null || p.to >= ym))
  expect(ph, 'a phase covers this month (run scripts/test-server/seed.mjs)').toBeTruthy()
  const name = `${MARK} 390`
  const acc = await api(request, 'POST', '/api/accounts', ACC(`${MARK} acc390`))
  const tg = await api(request, 'POST', '/api/targets', { name, kind: 'fixed', accountId: acc.json.id, amountMode: 'amount' })
  try {
    expect(tg.status).toBe(201)
    const { id: phId, ...phBody } = ph!
    expect((await api(request, 'PUT', `/api/phases/${phId}`, { ...phBody, amounts: { ...ph!.amounts, [tg.json.id]: 12_345 } })).status).toBe(200)
    const open = async () => {
      await page.goto('/flow')
      await page.locator('.plist [data-node="pay"]').first().waitFor()
      // W-20: the target is in its account's row; that row's box lists it (the target's own box has its 고치기)
      await page.locator(`.plist [data-node="ac:${acc.json.id}"]`).click()
      await page.locator(`[data-testid="allot-target"][data-name="${name}"]`).locator('visible=true').click()
      await page.getByRole('button', { name: `${name} 고치기`, exact: true }).locator('visible=true').click()
      return sheet(page, '분배 대상 수정')
    }
    let ed = await open()
    const from = ed.getByRole('group', { name: '보내는 시작 달 (선택)', exact: true })
    const until = ed.getByRole('group', { name: '멈춤 달 (선택)', exact: true })
    await expect(from).toHaveCount(1)
    await expect(until).toHaveCount(1)
    for (const f of [from, until]) {
      await f.scrollIntoViewIfNeeded()
      await expect(f.locator('.mptrig')).toBeInViewport()
    }
    await fillMonth(from, ym)
    await until.scrollIntoViewIfNeeded()
    await fillMonth(until, stop)
    await saveSheet(page, '분배 대상 수정')
    expect((await state(request)).targets.find((x) => x.id === tg.json.id)).toMatchObject({ fromYm: ym, stopYm: stop })
    // read back on the phone, from the server
    ed = await open()
    await until.scrollIntoViewIfNeeded()
    expect([await readMonth(from), await readMonth(until)]).toEqual([ym, stop])
    await page.keyboard.press('Escape')
  } finally {
    await api(request, 'DELETE', `/api/targets/${tg.json.id}`)
    if (ph) { const { id: phId, ...phBody } = ph; await api(request, 'PUT', `/api/phases/${phId}`, phBody) }
    await api(request, 'DELETE', `/api/accounts/${acc.json.id}`)
  }
})

// W-19 (S-30, the user's rule "이거 같은 통장으로 입출금은 안되게 해봐."): no money into the account it comes from, done as
// the user's tasks at 1519×798 on made-up accounts (the settings are put back at the end).
test.describe.serial('W-19 no money into the account it comes from', () => {
  let s0: State['settings']
  const acc: Record<'salary' | 'hub' | 'save', string> = { salary: '', hub: '', save: '' }
  let xf = ''
  let tg = ''
  test.beforeAll(async ({ request }) => {
    s0 = (await state(request)).settings
    for (const k of ['salary', 'hub', 'save'] as const) acc[k] = (await api(request, 'POST', '/api/accounts', ACC(`${MARK} w19 ${k}`))).json.id
    expect((await api(request, 'PUT', '/api/settings', { ...s0, payAccountId: acc.salary })).status).toBe(200)
    const ym = new Date().toISOString().slice(0, 7)
    xf = (await api(request, 'POST', '/api/transfers', { name: `${MARK} w19 적금`, fromAccountId: acc.hub, toAccountId: acc.save, amount: 100_000, day: 27, fromYm: ym, stopYm: null })).json.id
    tg = (await api(request, 'POST', '/api/targets', { name: `${MARK} w19 hub target`, kind: 'fixed', accountId: acc.hub, amountMode: 'outgo' })).json.id
  })
  test.afterAll(async ({ request }) => {
    await api(request, 'PUT', '/api/settings', { ...s0, payAccountId: s0.payAccountId ?? null })
    if (xf) await api(request, 'DELETE', `/api/transfers/${xf}`)
    if (tg) await api(request, 'DELETE', `/api/targets/${tg}`)
    for (const id of Object.values(acc)) if (id) await api(request, 'DELETE', `/api/accounts/${id}`)
  })
  test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: 1519, height: 798 }) })

  test('(1) a regular transfer moved to leave the pay account is drawn from the pay card, not from a target', async ({ page, request }) => {
    await flow(page)
    // W-20: a ribbon from the hub's account card to the saving account's card (was: from the hub's target to a transfer card)
    await expect(page.locator(`.ribbons path[data-link="ac:${acc.hub}>ac:${acc.save}"]`)).toHaveCount(1)
    await page.locator(`.dcanvas [data-node="ac:${acc.save}"]`).click()
    await box(page).getByTestId('allot-in').filter({ hasText: `${MARK} w19 적금` }).click()
    await box(page).getByRole('button', { name: new RegExp(`${MARK} w19 적금 고치기$`) }).click()
    const ed = sheet(page, /정기 이체/)
    await choose(ed.locator('#tr-from'), acc.salary)
    await ed.getByRole('button', { name: '저장', exact: true }).click()
    await expect(ed).toHaveCount(0)
    expect((await state(request)).transfers.find((x) => x.id === xf)?.fromAccountId).toBe(acc.salary)
    await reflow(page)
    await expect(page.locator(`.ribbons path[data-link="pay>ac:${acc.save}"]`)).toHaveCount(1)
    await expect(page.locator(`.ribbons path[data-link="ac:${acc.hub}>ac:${acc.save}"]`)).toHaveCount(0)
  })

  test('(2) the target dialog shows the pay account as a row that cannot be chosen, and says why', async ({ page }) => {
    await flow(page)
    await page.getByTestId('add-target').first().click()
    const add = sheet(page, '분배 대상 추가')
    await add.locator('#tg-acc').click()
    const list = page.getByRole('listbox')
    const pay = list.locator(`[role="option"][data-value="${acc.salary}"]`)
    await expect(pay).toContainText(`${MARK} w19 salary · 월급이 들어오는 통장이라 고를 수 없어요`)
    await expect(pay).toHaveAttribute('data-disabled', '')
    await expect(list.locator(`[role="option"][data-value="${acc.hub}"]`)).not.toHaveAttribute('data-disabled', '')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
  })

  test('(3) choosing a pay account that a target points to: the form names the target before saving, and the save unlinks it', async ({ page, request }) => {
    await flow(page, '분배 설정')
    const form = page.getByRole('form', { name: '분배 설정' })
    await expect(form.getByTestId('pay-unlinks')).toHaveCount(0)
    await choose(form.locator('#st-payacc'), acc.hub)
    await expect(form.getByTestId('pay-unlinks')).toContainText(`'${MARK} w19 hub target'`)
    await form.getByRole('button', { name: '저장', exact: true }).click()
    await expect.poll(async () => (await state(request)).settings.payAccountId).toBe(acc.hub)
    expect((await state(request)).targets.find((x) => x.id === tg)?.accountId).toBe(null)
    await expect(form.getByTestId('pay-unlinks')).toHaveCount(0) // the store read the unlinked target back
  })
})
