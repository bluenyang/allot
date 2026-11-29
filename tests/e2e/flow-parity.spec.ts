// spec 019 (0.1.10-rc.2): what the Money flow screen must keep. This part (W-7, W-8) checks the regular transfer editor
// and the salary's account where they live before W-9 moves them (월급 분배 › 통장·생활비·설정): a transfer is made in the
// editor, read back from the server, shown in both accounts' sheets, changed and deleted; the account delete says how
// many transfers go with it; 월급 받는 통장 is saved, read back, kept by a save of another field and cleared.
// Every row made here carries the run mark and is removed by id in `finally`; the settings are put back.
// It changes the settings, so it runs only on a throwaway server (:15174, or :15184 of scripts/test-server/disposable.sh
// started with STATIC_DIR=dist).
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { MARK as RUN, choose, saveSheet, sheet } from './helpers'

const THROWAWAY = ['http://127.0.0.1:15174', 'http://127.0.0.1:15184']
if (!THROWAWAY.includes(process.env.BASE ?? '')) throw new Error(`flow-parity.spec runs only against ${THROWAWAY.join(' or ')} (BASE=${process.env.BASE ?? 'unset'})`)

const MARK = `${RUN}-fp`

async function api(request: APIRequestContext, method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, data?: unknown) {
  const base = test.info().project.use.baseURL!
  const r = await request.fetch(path, { method, data, headers: { origin: base } })
  return { status: r.status(), json: await r.json().catch(() => null) }
}
type Transfer = { id: string; name: string; fromAccountId: string; toAccountId: string; amount: number; day: number; fromYm: string; stopYm: string | null; shift: string }
type State = { settings: Record<string, unknown> & { payAccountId?: string | null; netPay: number }; accounts: { id: string; name: string }[]; transfers: Transfer[] }
const state = async (request: APIRequestContext) => (await api(request, 'GET', '/api/state')).json as State
const ACC = (name: string) => ({ name, role: '', inflow: '', outflow: '' })

async function accountsTab(page: Page) {
  await page.goto('/pay')
  await page.getByRole('tab', { name: '통장·생활비·설정' }).click()
  await expect(page.getByTestId('accounts-table')).toBeVisible()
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
      await accountsTab(page)
      await choose(form.locator('#st-payacc'), { label: `${MARK} salary` })
      await form.getByRole('button', { name: '저장', exact: true }).click()
      await expect.poll(async () => (await state(request)).settings.payAccountId).toBe(id)
      // after a reload the select shows it; a save of the net pay alone keeps it
      await accountsTab(page)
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
