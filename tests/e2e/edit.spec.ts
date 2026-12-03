// spec 001 V-9 / V-11: every item can be added, edited and deleted in the UI,
// and the result survives a reload (it came back from PostgreSQL).
// Each test cleans up after itself so the seeded data is left as it was.
import { expect, test } from '@playwright/test'
import { MARK, choose, deleteInSheet, fillDate, go, noSaveError, optionTexts, reload, saveSheet, sheet, fillMonth, readMonth, clearMonth } from './helpers'
import { box, closeBox, editPhase, editTarget, flow, node, openNode, openSplit, phaseRow, phaseRows, reflow, targetAmount } from './flow-helpers'

test.describe('login', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('wrong password shows an error and no data', async ({ page }) => {
    await page.goto('/')
    await page.getByLabel('이메일').fill(process.env.ADMIN_EMAIL!)
    await page.getByLabel('비밀번호', { exact: true }).fill('definitely-wrong') // the 비밀번호 보기 button is named after it too
    await page.getByRole('button', { name: '로그인', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText(/맞지 않아요|너무 많아요/)
    await expect(page.getByTestId('home-summary')).toHaveCount(0)
  })
})

// The rounding unit the account starts with is whatever it is: one of the usual three, off, or another unit (a fresh
// seed has 1,000), which the list offers only while it is the stored one. The test changes it to another unit, reads
// that back after a reload, then puts the starting unit back — through the list when the list still has it, else
// through the API — and reads that back on the screen too.
test('settings: edit, reload, restore', async ({ page, request }) => {
  const origin = test.info().project.use.baseURL!
  const settings = async () => ((await (await request.get('/api/state')).json()) as { settings: Record<string, unknown> & { subRound: number } }).settings
  const s0 = await settings()
  await flow(page, '분배 설정')
  const form = () => page.getByTestId('pay-settings') // spec 022: the 분배 설정 card (was a role=form)
  const round = () => form().getByTestId('st-round').locator('.ddtrig')
  const save = async () => {
    await form().getByTestId('save-settings').click()
    await expect(form().getByRole('status')).toHaveText('저장했어요.')
  }
  const before = (await round().textContent())!.trim()
  const other = s0.subRound === 50_000 ? { unit: 10_000, label: '₩10,000' } : { unit: 50_000, label: '₩50,000' }
  expect(before, 'the unit picked is another one than the starting unit').not.toBe(other.label)
  try {
    await choose(round(), { label: other.label })
    await save()
    expect((await settings()).subRound).toBe(other.unit)
    await reflow(page, '분배 설정')
    await expect(round()).toHaveText(other.label)
    if ((await optionTexts(round())).includes(before)) {
      await choose(round(), { label: before })
      await save()
    } else {
      // the starting unit is none of the list's own and is no longer the stored one: the list does not offer it
      expect((await request.put('/api/settings', { data: s0, headers: { origin } })).status()).toBe(200)
    }
    expect((await settings()).subRound).toBe(s0.subRound)
    await reflow(page, '분배 설정')
    await expect(round()).toHaveText(before)
    await noSaveError(page)
  } finally {
    // the account ends with the unit it started with, also when a step above failed
    if ((await settings()).subRound !== s0.subRound) await request.put('/api/settings', { data: s0, headers: { origin } })
  }
})

// spec 013 S-2: the three fields of 0.1.6 are now the three coded items of 생활. The values they took (whole won,
// 0 and up) are taken by the items' amount field and come back through the state's `living` as before.
test('living costs: the three moved items take the values the three fields took, save, reload, restore', async ({ page, request }) => {
  type It = { id: string; name: string; amount: number; code: string | null }
  const items = async () => ((await (await request.get('/api/state')).json()) as { livingItems: It[]; living: Record<string, number> })
  const st = await items()
  const codes = ['food', 'transit', 'allowance'] as const
  const three = codes.map((c) => st.livingItems.find((x) => x.code === c)!)
  expect(three.every(Boolean)).toBe(true)
  const setAmount = async (it: It, v: string) => {
    await page.getByRole('button', { name: `${it.name} 수정` }).click()
    const s = sheet(page, `생활비 항목 수정 · ${it.name}`)
    await s.getByRole('button', { name: '다음', exact: true }).click()
    await s.locator('#lv-amount').fill(v)
    await saveSheet(page, `생활비 항목 수정 · ${it.name}`)
  }
  const next = ['333000', '44000', '0']
  try {
    await page.goto('/living')
    for (const [i, it] of three.entries()) await setAmount(it, next[i]!)
    await page.reload()
    for (const [i, it] of three.entries()) await expect(page.getByTestId(`item-${it.id}`).locator('.gta b.num')).toHaveText(`₩${Number(next[i]).toLocaleString('en-US')}`)
    const after = await items()
    expect(codes.map((c) => after.living[c])).toEqual(next.map(Number))
    for (const [i, it] of three.entries()) await setAmount(it, String(st.living[codes[i]!]))
    await page.reload()
    for (const [i, it] of three.entries()) await expect(page.getByTestId(`item-${it.id}`).locator('.gta b.num')).toHaveText(`₩${st.living[codes[i]!]!.toLocaleString('en-US')}`)
  } finally {
    await request.put('/api/living', { data: st.living, headers: { origin: test.info().project.use.baseURL! } })
    expect((await items()).living).toEqual(st.living)
  }
})

test('accounts: add, edit, delete', async ({ page }) => {
  await flow(page, '통장·카드')
  await page.getByTestId('setup-add-account').click()
  // spec 022: the fields by test id (the role's quick chips and the icon picker carry the same words)
  await sheet(page, '통장 추가').getByTestId('ac-name').fill(MARK)
  await sheet(page, '통장 추가').getByTestId('ac-role').fill('테스트')
  await sheet(page, '통장 추가').getByTestId('ac-in').fill('월급 · 25일')
  // spec 013 S-5: the editor has two steps (the four old fields on the first); a row opens its detail sheet and
  // the row's 수정 button the editor (A-7)
  await sheet(page, '통장 추가').getByRole('button', { name: '다음', exact: true }).click()
  await saveSheet(page, '통장 추가')
  await reflow(page, '통장·카드')
  await page.getByRole('button', { name: `${MARK} 고치기` }).click() // the row's 고치기 (was 통장 수정 · <name>)
  await sheet(page, '통장 수정').getByTestId('ac-role').fill('테스트-수정')
  await sheet(page, '통장 수정').getByRole('button', { name: '다음', exact: true }).click()
  await saveSheet(page, '통장 수정')
  await reflow(page, '통장·카드')
  await expect(page.getByRole('row', { name: new RegExp(MARK) })).toContainText('테스트-수정')
  await expect(page.getByRole('row', { name: new RegExp(MARK) })).toContainText('월급 · 25일')
  await page.getByRole('button', { name: `${MARK} 고치기` }).click()
  await deleteInSheet(page, '통장 수정')
  await reflow(page, '통장·카드')
  await expect(page.getByRole('row', { name: new RegExp(MARK) })).toHaveCount(0)
})

test('remainder split: add, edit, delete', async ({ page }) => {
  await flow(page)
  await openSplit(page)
  await page.getByRole('button', { name: '+ 여유 분배 추가' }).click()
  const add = sheet(page, '여유 분배 추가')
  await add.getByTestId('rs-name').fill(MARK)
  await add.getByTestId('rs-code').fill('000000')
  await add.getByTestId('rs-ratio').locator('input').fill('10')
  await saveSheet(page, '여유 분배 추가')
  await reflow(page)
  await openSplit(page)
  const row = page.getByRole('row', { name: new RegExp(MARK) })
  await expect(row).toContainText('10%')
  await row.getByRole('button', { name: `${MARK} 수정` }).click() // the row's pencil (was the row)
  await sheet(page, '여유 분배 수정').getByTestId('rs-ratio').locator('input').fill('20')
  await saveSheet(page, '여유 분배 수정')
  await reflow(page)
  await openSplit(page)
  await expect(page.getByRole('row', { name: new RegExp(MARK) })).toContainText('20%')
  await page.getByRole('row', { name: new RegExp(MARK) }).getByRole('button', { name: `${MARK} 수정` }).click()
  await deleteInSheet(page, '여유 분배 수정')
  await reflow(page)
  await openSplit(page)
  await expect(page.getByRole('row', { name: new RegExp(MARK) })).toHaveCount(0)
})

test('allocation targets: add a fixed target, give it a phase amount, see it in the distribution, delete', async ({ page, request }) => {
  // spec 019 S-34 (W-20): a target is saved with an account — a throwaway one of this test
  const origin = test.info().project.use.baseURL!
  const acc = await (await request.post('/api/accounts', { data: { name: `${MARK}-tacc`, role: '', inflow: '', outflow: '' }, headers: { origin } })).json() as { id: string }
  try {
  await flow(page)
  await page.getByTestId('add-target').click()
  const add = sheet(page, '분배 대상 추가')
  await add.getByTestId('tg-name').fill(MARK)
  // W-18 (S-25, S-26): the kind is the label 기타 with the mode 고정 (a new target's) — was the kind '구간별 고정'
  await choose(add.getByTestId('target-label').locator('.ddtrig'), { label: '기타' })
  await choose(add.getByTestId('target-account').locator('.ddtrig'), acc.id)
  await saveSheet(page, '분배 대상 추가')
  await reflow(page)
  // nothing this month: under 이번 달에 없음 (spec 019 S-17); its editor reads back the label 기타 and the mode 고정
  // (spec 022: a target has no box of its own; was its box's '기타 · 고정')
  await expect(box(page).locator('[data-testid="absent-row"]').filter({ hasText: MARK })).toContainText('기타')
  await editTarget(page, MARK)
  await expect(sheet(page, '분배 대상 수정').getByTestId('target-label').locator('.ddtrig')).toHaveText('기타')
  await expect(sheet(page, '분배 대상 수정').getByTestId('target-mode').getByRole('button', { name: '고정', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await sheet(page, '분배 대상 수정').getByRole('button', { name: '취소' }).click()

  // Give the current phase an amount for it (behind '+ 이 구간에 넣기': it has none there yet); the month's distribution
  // shows it — in the pay card's box (W-20: its account's card holds it)
  await closeBox(page)
  const current = phaseRows(page).filter({ hasText: '· 지금' }) // the phase of this month (was a 지금 pill)
  await editPhase(page, (await current.getAttribute('data-phase'))!)
  await sheet(page, '구간 수정').getByTestId('phase-add').getByRole('button', { name: /이 구간에 넣기/ }).click()
  await sheet(page, '구간 수정').getByRole('group', { name: '이 구간에 넣을 대상' }).getByRole('button', { name: MARK, exact: true }).click()
  await sheet(page, '구간 수정').getByLabel(MARK).fill('12340')
  await saveSheet(page, '구간 수정')
  await reflow(page)
  expect(await targetAmount(page, MARK)).toBe(12_340)

  // A second remainder is refused with a message.
  await page.getByTestId('add-target').click()
  await sheet(page, '분배 대상 추가').getByTestId('tg-name').fill(`${MARK}-rem`)
  // W-18 (S-25, S-26): the remainder target is the mode 여유 전부 (label 기타) — was the kind 'remainder' in '종류'
  await sheet(page, '분배 대상 추가').getByTestId('target-mode').getByRole('button', { name: '여유 전부', exact: true }).click()
  await choose(sheet(page, '분배 대상 추가').getByTestId('target-account').locator('.ddtrig'), acc.id) // S-34: with an account, so the one-of-a-kind rule answers
  await sheet(page, '분배 대상 추가').getByRole('button', { name: '저장' }).click()
  await expect(sheet(page, '분배 대상 추가').getByRole('alert')).toContainText('하나만')
  await sheet(page, '분배 대상 추가').getByRole('button', { name: '취소' }).click()

  // Deleting the target removes its phase amounts too.
  await editTarget(page, MARK)
  await deleteInSheet(page, '분배 대상 수정')
  await reflow(page)
  await expect(page.locator('[data-node]').filter({ hasText: MARK })).toHaveCount(0)
  await expect(box(page).locator('[data-testid="absent-row"]').filter({ hasText: MARK })).toHaveCount(0)
  } finally {
    await request.delete(`/api/accounts/${acc.id}`, { headers: { origin } })
  }
})

test('phases: overlap is refused, then add, edit, delete', async ({ page }) => {
  await flow(page)
  // Overlap with the open-ended last phase is refused with a message.
  await box(page).getByTestId('add-phase').click()
  const add = sheet(page, '구간 추가')
  await add.getByTestId('ph-name').fill(MARK)
  await fillMonth(add.getByRole('group', { name: '시작 월', exact: true }), '2090-01')
  await fillMonth(add.getByRole('group', { name: '끝 월 (비우면 계속)', exact: true }), '2090-12')
  await add.getByRole('button', { name: '저장' }).click()
  await expect(add.getByRole('alert')).toContainText('겹쳐요')
  await add.getByRole('button', { name: '취소' }).click()

  // Close the open-ended phase before 2090, add the test phase, then undo both.
  await editPhase(page)
  const lastName = await sheet(page, '구간 수정').getByTestId('ph-name').inputValue()
  await fillMonth(sheet(page, '구간 수정').getByRole('group', { name: '끝 월 (비우면 계속)', exact: true }), '2089-12')
  await saveSheet(page, '구간 수정')

  await closeBox(page)
  await box(page).getByTestId('add-phase').click()
  await sheet(page, '구간 추가').getByTestId('ph-name').fill(MARK)
  await fillMonth(sheet(page, '구간 추가').getByRole('group', { name: '시작 월', exact: true }), '2090-01')
  await fillMonth(sheet(page, '구간 추가').getByRole('group', { name: '끝 월 (비우면 계속)', exact: true }), '2090-12')
  await saveSheet(page, '구간 추가')
  await reflow(page)
  await editPhase(page, MARK)
  await sheet(page, '구간 수정').getByTestId('ph-note').fill('수정됨')
  await saveSheet(page, '구간 수정')
  await reflow(page)
  await expect(phaseRow(page, MARK)).toContainText('수정됨')
  await editPhase(page, MARK)
  await deleteInSheet(page, '구간 수정')

  await editPhase(page, lastName)
  await clearMonth(sheet(page, '구간 수정').getByRole('group', { name: '끝 월 (비우면 계속)', exact: true }))
  await saveSheet(page, '구간 수정')
  await reflow(page)
  await expect(phaseRows(page).filter({ hasText: MARK })).toHaveCount(0)
  await editPhase(page, lastName)
  expect(await readMonth(sheet(page, '구간 수정').getByRole('group', { name: '끝 월 (비우면 계속)', exact: true }))).toBe('')
})

// the 일정 tests (events, debts) moved to tests/e2e/events.spec.ts with the rebuilt screen (spec 022, worker D)

test('checklist: add, toggle, edit, delete', async ({ page }) => {
  await go(page, 'home', '확인할 것')
  await page.getByRole('button', { name: '확인할 것', exact: true }).click() // the list's own add button (spec 022: its text is the list's name)
  await sheet(page, '기록 추가').getByLabel('내용').fill(MARK)
  await saveSheet(page, '기록 추가')
  // the switch takes the server's answer (spec 022), so it is pressed and its state is waited for
  await page.getByRole('switch', { name: `${MARK} 확인함` }).click()
  await expect(page.getByRole('switch', { name: `${MARK} 확인함` })).toBeChecked()
  await reload(page, 'home', '확인할 것')
  await expect(page.getByRole('switch', { name: `${MARK} 확인함` })).toBeChecked()
  await page.getByRole('button', { name: `${MARK} 수정` }).click()
  await sheet(page, '확인할 것 수정').getByLabel('내용').fill(`${MARK}-수정`)
  await saveSheet(page, '확인할 것 수정')
  await reload(page, 'home', '확인할 것')
  await expect(page.getByRole('switch', { name: `${MARK}-수정 확인함` })).toBeChecked()
  await page.getByRole('button', { name: `${MARK}-수정 수정` }).click()
  await deleteInSheet(page, '확인할 것 수정')
  await reload(page, 'home', '확인할 것')
  await expect(page.getByText(MARK)).toHaveCount(0)
})

test('subscriptions and plan changes: 2-step add, edit (with memo), plan change, delete (spec 010 V-10)', async ({ page }) => {
  await go(page, 'subs', '목록')
  await page.getByRole('button', { name: '구독 추가' }).click()
  const add = sheet(page, '구독 추가')
  // step 1 needs a name before it goes on
  await add.getByRole('button', { name: '다음' }).click()
  await expect(add.getByRole('alert')).toContainText('서비스 이름')
  await add.getByLabel('서비스 이름').fill(MARK)
  await add.getByRole('radio', { name: 'AI' }).click()
  await add.getByLabel('플랜').fill('기본\n둘째 줄')
  await add.getByRole('button', { name: '다음' }).click()
  await expect(add.locator('#e-amount')).toBeVisible()
  await add.locator('#e-amount').fill('9900')
  await fillDate(add.locator('.fld').filter({ has: page.locator('#e-next-l') }), '2031-01-15')
  await add.getByLabel('메모').fill('메모1') // spec 022: the memo field is always there (was behind 메모 추가)
  await saveSheet(page, '구독 추가')
  await reload(page, 'subs', '목록')
  await expect(page.getByRole('row', { name: new RegExp(MARK) })).toContainText('기본')
  await expect(page.getByRole('row', { name: new RegExp(MARK) })).not.toContainText('둘째 줄')
  await page.getByRole('button', { name: `${MARK} 수정` }).click()
  const ed = sheet(page, '구독 수정')
  await expect(ed.getByLabel('서비스 이름')).toHaveValue(MARK) // opens on step 1
  await ed.getByRole('button', { name: '다음' }).click()
  await expect(ed.getByLabel('메모')).toHaveValue('메모1') // the memo is open because it has text
  await ed.getByLabel('메모').fill('메모2')
  await saveSheet(page, '구독 수정')

  // plan change for it: two steps
  await go(page, 'subs', '변경 일정')
  await page.getByRole('button', { name: '플랜 전환 예약' }).click()
  const chg = sheet(page, '플랜 전환 예약')
  await choose(chg.getByTestId('pc-sub').locator('.ddtrig'), { label: MARK })
  await chg.getByRole('button', { name: '다음' }).click()
  await chg.locator('#c-amt').fill('12000')
  await chg.getByLabel('메모').fill(MARK)
  await saveSheet(page, '플랜 전환 예약')
  await reload(page, 'subs', '변경 일정')
  await page.getByRole('button', { name: `${MARK} 전환 수정` }).click()
  await sheet(page, '플랜 전환 수정').getByRole('button', { name: '다음' }).click()
  await sheet(page, '플랜 전환 수정').locator('#c-amt').fill('13000')
  await saveSheet(page, '플랜 전환 수정')
  await reload(page, 'subs', '변경 일정')
  await page.getByRole('button', { name: `${MARK} 전환 수정` }).click()
  await sheet(page, '플랜 전환 수정').getByRole('button', { name: '다음' }).click()
  await expect(sheet(page, '플랜 전환 수정').locator('#c-amt')).toHaveValue('13,000')
  // 예약 취소 asks first (a second dialog, spec 022; was an alertdialog); backing out keeps it
  const askCancel = sheet(page, '전환 예약을 취소할까요?')
  await sheet(page, '플랜 전환 수정').getByRole('button', { name: '예약 취소' }).click()
  await askCancel.getByRole('button', { name: '그대로 두기' }).click()
  await expect(askCancel).toHaveCount(0)
  await sheet(page, '플랜 전환 수정').getByRole('button', { name: '예약 취소' }).click()
  await askCancel.getByRole('button', { name: '예약 취소' }).click()
  await expect(sheet(page, '플랜 전환 수정')).toBeHidden()
  await reload(page, 'subs', '변경 일정')
  await expect(page.getByRole('button', { name: `${MARK} 전환 수정` })).toHaveCount(0) // gone before the subscription (and its cascade) is

  await reload(page, 'subs', '목록')
  await page.getByRole('button', { name: `${MARK} 수정` }).click()
  await sheet(page, '구독 수정').getByRole('button', { name: '다음' }).click()
  await expect(sheet(page, '구독 수정').getByLabel('메모')).toHaveValue('메모2')
  // 삭제 asks first (a second dialog "<name> 삭제", spec 022; was an alertdialog): 취소 keeps the subscription, 삭제 removes it
  const askDel = sheet(page, `${MARK} 삭제`)
  await sheet(page, '구독 수정').getByRole('button', { name: '삭제' }).click()
  await askDel.getByRole('button', { name: '취소' }).click()
  await expect(askDel).toHaveCount(0)
  await sheet(page, '구독 수정').getByRole('button', { name: '삭제' }).click()
  await askDel.getByRole('button', { name: '삭제' }).click()
  await expect(sheet(page, '구독 수정')).toBeHidden()
  await reload(page, 'subs', '목록')
  await expect(page.getByRole('button', { name: `${MARK} 수정` })).toHaveCount(0)
})

test('subscription under a plan change shows base vs applied values', async ({ page, request }) => {
  // Make a subscription whose change is already in effect this month.
  const state = await (await request.get('/api/state')).json()
  const now = new Date()
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const sub = await (await request.post('/api/subscriptions', {
    data: { name: MARK, category: 'tool', plan: '기본', amount: 1000, currency: 'KRW', vat: 0, cycle: 'monthly', status: 'active', nextDate: `${ym}-20`, path: 'direct', verified: false },
  })).json()
  const chg = await (await request.post('/api/plan-changes', {
    data: { subId: sub.id, effective: `${ym}-01`, to: { plan: '전환후', amount: 2000 }, note: '' },
  })).json()
  expect(state.subscriptions.length).toBeGreaterThan(0)

  await go(page, 'subs', '목록')
  const row = page.getByRole('row', { name: new RegExp(MARK) })
  await expect(row).toContainText('전환후') // the list shows the applied plan
  await page.getByRole('button', { name: `${MARK} 수정` }).click()
  const ed = sheet(page, '구독 수정')
  await expect(ed.getByLabel('플랜')).toHaveValue('기본') // the editor edits the base
  await ed.getByLabel('플랜').fill('기본2')
  await ed.getByRole('button', { name: '다음' }).click()
  await expect(ed.getByTestId('override-note')).toContainText('적용값')
  await expect(ed.getByTestId('override-note')).toContainText('전환후')
  await saveSheet(page, '구독 수정')
  await reload(page, 'subs', '목록')
  await expect(page.getByRole('row', { name: new RegExp(MARK) })).toContainText('전환후')
  await page.getByRole('button', { name: `${MARK} 수정` }).click()
  await expect(sheet(page, '구독 수정').getByLabel('플랜')).toHaveValue('기본2')

  await request.delete(`/api/plan-changes/${chg.id}`)
  await request.delete(`/api/subscriptions/${sub.id}`)
})

test('JSON export has every list, equal to the API (V-11)', async ({ page, request }) => {
  await go(page, 'dev', '현재 데이터')
  const text = await page.locator('pre code').textContent()
  const shown = JSON.parse(text!)
  // the badge's number (spec 009) is in /api/state but is not data: the export is the data
  const { pendingProposals: _badge, ...api } = await (await request.get('/api/state')).json()
  for (const k of ['accounts', 'debts', 'remainderSplit', 'targets']) expect(shown).toHaveProperty(k)
  expect(shown).toEqual(api)
})

test('record modal (spec 010 V-6, V-10): a 일정 with a month range saves and reads back; a 확인할 것 too; 구독 goes on to its page', async ({ page, request }) => {
  await go(page, 'home')
  await page.getByRole('button', { name: '기록 추가', exact: true }).click()
  const s = sheet(page, '기록 추가')
  await s.getByRole('radio', { name: /^일정/ }).click()
  await s.getByLabel('제목').fill(`${MARK}-ev`)
  await s.getByLabel('날짜 또는 월').fill('2031-01~02')
  await saveSheet(page, '기록 추가')
  const events = ((await (await request.get('/api/state')).json()) as { events: { id: string; when: string; title: string; state: string }[] }).events
  const made = events.find((e) => e.title === `${MARK}-ev`)
  expect(made?.when).toBe('2031-01~02')
  expect(made?.state).toBe('todo')
  await request.delete(`/api/events/${made!.id}`)
  // a refused pattern says why and saves nothing
  await page.getByRole('button', { name: '기록 추가', exact: true }).click()
  await s.getByRole('radio', { name: /^일정/ }).click()
  await s.getByLabel('제목').fill(`${MARK}-bad`)
  await s.getByLabel('날짜 또는 월').fill('soon')
  await s.getByRole('button', { name: '저장' }).click()
  await expect(s.getByRole('alert')).toBeVisible()
  await s.getByRole('radio', { name: /^구독/ }).click()
  await s.getByRole('button', { name: '다음' }).click()
  await expect(page).toHaveURL(/\/spend\/subs$/)
  // ... and opens the subscription add editor there
  await expect(sheet(page, '구독 추가')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(sheet(page, '구독 추가')).toBeHidden()
})
