// 생활 · 저축 · 투자 rebuilt from the design (spec 022 R-4, R-5, R-8; worker C). The screens' head (month, CSV, the main
// button), the tiles, the strip (the split saved at once), the list (a row picks the item, the aside shows it, the pencil
// opens its dialog) and the kit dialogs that replaced master's editors: every value the old editors stored is saved
// through the new dialog and read back from the API and the reopened dialog (AGENTS.md: a reshaped input keeps every
// old value) — a typed kind (기타), a typed term, rate, goal, 만기 후, a phase amount, the memo, 언제부터; a ratio in
// percent; the yearly limit a chip fills; a living item's pay method and its clearing. Rows made here carry the run
// mark and are removed in `finally`; the settings changed here are put back.
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { MARK as RUN } from './helpers'

// It writes rows and settings: only on the throwaway test server (:15174), never the staging stack the user uses.
const TEST_SERVER = 'http://127.0.0.1:15174'
if ((process.env.BASE ?? '') !== TEST_SERVER) throw new Error(`budget-screens.spec runs only against ${TEST_SERVER} (BASE=${process.env.BASE ?? 'unset'})`)

const MARK = `${RUN}-bs`

async function api(request: APIRequestContext, method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, data?: unknown) {
  const base = test.info().project.use.baseURL!
  const r = await request.fetch(path, { method, data, headers: { origin: base } })
  return { status: r.status(), json: await r.json().catch(() => null) }
}
type Row = Record<string, unknown> & { id: string; name: string }
type Phase = { id: string; name: string; from: string; to: string | null; amounts: Record<string, number> }
type State = { settings: Record<string, unknown> & { savingSplit?: string; investSplit?: string }; accounts: Row[]; livingItems: Row[]; phases: Phase[] }
const state = async (request: APIRequestContext) => (await api(request, 'GET', '/api/state')).json as State
const kst = () => new Date().toLocaleString('sv', { timeZone: 'Asia/Seoul' })
const thisYm = () => kst().slice(0, 7)
const phaseAt = (phases: Phase[], ym: string) => phases.find((p) => p.from <= ym && (p.to === null || p.to >= ym)) ?? null
const dialog = (page: Page, name: string | RegExp) => page.getByRole('dialog', { name })
async function saveDialog(page: Page, name: string, testid: string) {
  const d = dialog(page, name)
  await d.getByTestId(testid).click()
  await expect(d).toBeHidden()
}

test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: 1440, height: 900 }) })

test('(R-4) 저축 · 투자 · 생활: the head, tiles, strip, list and aside are drawn; CSV downloads the month', async ({ page }) => {
  for (const [path, title, group] of [['/saving', '저축', 'saving'], ['/invest', '투자', 'invest'], ['/living', '생활', 'living']] as const) {
    await page.goto(path)
    const root = page.getByTestId(`budget-${group}`)
    await expect(root.getByRole('heading', { level: 1 })).toHaveText(title)
    await expect(root.getByTestId('budget-tiles').locator('.stat')).toHaveCount(4)
    await expect(root.getByTestId('budget-src')).toBeVisible()
    await expect(root.getByTestId('budget-list')).toBeVisible()
    const dl = page.waitForEvent('download')
    await root.getByTestId('budget-csv').click()
    expect((await dl).suggestedFilename()).toBe(`allot-${group}-${thisYm()}.csv`)
  }
})

test('(R-5) 저축: every value the old editor stored is saved by the new dialog and read back; the row picks the aside; delete asks first', async ({ page, request }) => {
  const st0 = await state(request)
  const ym = thisYm()
  const phase = phaseAt(st0.phases, ym)
  const name = `${MARK}-sv`
  const mine = async () => (await state(request)).accounts.filter((x) => x.name === name)
  try {
    if (st0.settings.savingSplit !== 'amount') expect((await api(request, 'PUT', '/api/settings', { ...st0.settings, savingSplit: 'amount' })).status).toBe(200)
    await page.goto('/saving')
    await page.getByTestId('budget-add').click()
    const d = dialog(page, '저축 상품 추가')
    await d.getByRole('radio', { name: '기타' }).click()
    await d.getByTestId('bi-kind-other').fill('E2E kind')
    await d.getByTestId('bi-name').fill(name)
    await d.getByTestId('bi-bank').fill('E2E Bank')
    await d.getByTestId('bi-last4').fill('0123')
    await d.getByTestId('bi-next').click()
    await d.getByTestId('bi-amount').locator('input').fill('123000')
    if (phase) await d.getByTestId(`bi-ph-${phase.id}`).locator('input').fill('45000')
    await d.getByTestId('bi-rate').fill('연 3.4%')
    await d.getByTestId('bi-goal').locator('input').fill('4000000')
    await d.getByTestId('bi-term').getByRole('radio', { name: '직접 입력' }).click()
    await d.getByTestId('bi-term-other').fill('2027-06까지')
    await d.getByTestId('bi-after').fill('E2E after')
    await d.getByTestId('bi-from').getByRole('button', { name: '이번 달부터' }).click()
    await d.getByTestId('bi-note').fill('E2E memo')
    await saveDialog(page, '저축 상품 추가', 'bi-save')
    const [made] = await mine()
    expect(made).toMatchObject({
      group: 'saving', kind: 'E2E kind', bank: 'E2E Bank', last4: '0123', amount: 123_000, rate: '연 3.4%', goal: 4_000_000, term: '2027-06까지',
      afterMaturity: 'E2E after', from: ym, note: 'E2E memo', role: '', inflow: '', outflow: '', ratio: null, ...(phase ? { amounts: { [phase.id]: 45_000 } } : {}),
    })

    // the row picks the item; the aside shows it; its 고치기 reopens the dialog with every value
    const row = page.getByTestId(`item-${made!.id}`)
    await row.locator('.gtm').click()
    await expect(row.locator('.gtm')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('budget-detail').getByRole('heading', { level: 2 })).toHaveText(name)
    await page.getByTestId('budget-detail-edit').click()
    const e = dialog(page, `저축 상품 수정 · ${name}`)
    await expect(e.getByTestId('bi-name')).toHaveValue(name)
    await expect(e.getByRole('radio', { name: '기타' })).toHaveAttribute('aria-checked', 'true')
    await expect(e.getByTestId('bi-kind-other')).toHaveValue('E2E kind')
    await e.getByTestId('bi-next').click()
    await expect(e.getByTestId('bi-term-other')).toHaveValue('2027-06까지')
    await expect(e.getByTestId('bi-after')).toHaveValue('E2E after')
    await expect(e.getByTestId('bi-note')).toHaveValue('E2E memo')
    // saved again unchanged: the row stays as it was
    await saveDialog(page, `저축 상품 수정 · ${name}`, 'bi-save')
    const [again] = await mine()
    expect(again).toMatchObject({ kind: 'E2E kind', term: '2027-06까지', amount: 123_000, goal: 4_000_000, from: ym })

    // the pencil opens the same dialog; delete asks first
    await row.getByRole('button', { name: `${name} 수정` }).click()
    await e.getByTestId('bi-delete').click()
    await page.getByTestId('bi-delete-yes').click()
    await expect.poll(async () => (await mine()).length).toBe(0)
  } finally {
    for (const x of await mine()) await api(request, 'DELETE', `/api/accounts/${x.id}`)
    await api(request, 'PUT', '/api/settings', st0.settings)
  }
})

test('(R-5) 투자: the ISA chip fills the yearly limit; a ratio in percent is stored as a ratio; the split saves at once', async ({ page, request }) => {
  const st0 = await state(request)
  const name = `${MARK}-iv`
  const mine = async () => (await state(request)).accounts.filter((x) => x.name === name)
  try {
    if ((st0.settings.investSplit ?? 'ratio') !== 'amount') expect((await api(request, 'PUT', '/api/settings', { ...st0.settings, investSplit: 'amount' })).status).toBe(200)
    await page.goto('/invest')
    // the split on the strip: saved the moment it changes
    await page.getByTestId('budget-split').getByRole('button', { name: '비율로' }).click()
    await expect.poll(async () => (await state(request)).settings.investSplit).toBe('ratio')
    await page.getByTestId('budget-add').click()
    const d = dialog(page, '투자 계좌 추가')
    await expect(d.getByRole('radio', { name: 'ISA' })).toHaveAttribute('aria-checked', 'true')
    await d.getByTestId('bi-name').fill(name)
    await d.getByTestId('bi-next').click()
    await expect(d.getByTestId('bi-limit').locator('input')).toHaveValue('20,000,000')
    await d.getByTestId('bi-pct').locator('input').fill('12.5')
    await saveDialog(page, '투자 계좌 추가', 'bi-save')
    const [made] = await mine()
    expect(made).toMatchObject({ group: 'invest', kind: 'ISA', annualLimit: 20_000_000, ratio: 0.125 })
    // the weight tile: a ratio split with an item lacking a balance record tells no weight now
    await expect(page.locator('.stat[data-kpi="weight"] .stv')).toHaveText('—')
  } finally {
    for (const x of await mine()) await api(request, 'DELETE', `/api/accounts/${x.id}`)
    await api(request, 'PUT', '/api/settings', st0.settings)
  }
})

test('(R-5) 생활: kind, pay method (pressed again = none), amount, 언제부터, a phase amount and the memo are saved and read back', async ({ page, request }) => {
  const st0 = await state(request)
  const ym = thisYm()
  const phase = phaseAt(st0.phases, ym)
  const name = `${MARK}-lv`
  const mine = async () => (await state(request)).livingItems.filter((x) => x.name === name)
  try {
    await page.goto('/living')
    await page.getByTestId('budget-add').click()
    const d = dialog(page, '생활비 항목 추가')
    await d.getByRole('radio', { name: '생필품' }).click()
    await d.getByTestId('lv-name').fill(name)
    await d.getByTestId('lv-method').getByRole('radio', { name: '현금' }).click()
    await d.getByTestId('lv-next').click()
    await d.getByTestId('lv-amount').locator('input').fill('12340')
    await d.getByTestId('lv-from').getByRole('button', { name: '이번 달부터' }).click()
    if (phase) await d.getByTestId(`lv-ph-${phase.id}`).locator('input').fill('20000')
    await d.getByTestId('lv-note').fill('E2E memo')
    await saveDialog(page, '생활비 항목 추가', 'lv-save')
    const [made] = await mine()
    expect(made).toMatchObject({ kind: '생필품', payMethod: '현금', amount: 12_340, from: ym, code: null, note: 'E2E memo', amounts: phase ? { [phase.id]: 20_000 } : {} })

    await page.getByTestId(`item-${made!.id}`).getByRole('button', { name: `${name} 수정` }).click()
    const e = dialog(page, `생활비 항목 수정 · ${name}`)
    await expect(e.getByTestId('lv-method').getByRole('radio', { name: '현금' })).toHaveAttribute('aria-checked', 'true')
    await e.getByTestId('lv-method').getByRole('radio', { name: '현금' }).click() // pressed again: none
    await e.getByTestId('lv-next').click()
    await saveDialog(page, `생활비 항목 수정 · ${name}`, 'lv-save')
    const [edited] = await mine()
    expect(edited).toMatchObject({ payMethod: '', kind: '생필품', amount: 12_340, from: ym })
  } finally {
    for (const x of await mine()) await api(request, 'DELETE', `/api/living-items/${x.id}`)
  }
})
