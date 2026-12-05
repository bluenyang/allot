// spec 008 W-5 / V-2 (screen), V-3 (screen): 설정 › AI·연동 makes, lists and revokes API keys, and
// 관리 › API 키 switches the "no expiry" policy. Run on the dev stack; it leaves no key behind and
// puts the policy back. When ALLOT_API_KEY_NO_EXPIRY locks the policy the switch tests are skipped.
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

import { MARK, menu } from './helpers'

const NAME = `${MARK}-key`

/** Reject every proposal and revoke every key this run made (whatever the test got to), and check each call. */
async function cleanUp(request: APIRequestContext) {
  const props = (await (await request.get('/api/proposals?status=pending')).json()) as {
    id: string
    keyName: string
  }[]
  for (const p of props.filter((x) => x.keyName.startsWith(MARK)))
    expect((await request.post(`/api/proposals/${p.id}/reject`)).ok()).toBe(true)
  const list = (await (await request.get('/api/keys')).json()) as {
    keys: { id: string; name: string }[]
  }
  for (const k of list.keys.filter((x) => x.name.startsWith(MARK)))
    expect((await request.delete(`/api/keys/${k.id}`)).ok()).toBe(true)
}

async function openAi(page: Page) {
  await page.goto('/settings/ai')
  await expect(page.getByRole('heading', { name: 'API 키', exact: true })).toBeVisible()
}
// spec 022: the kit's dialogs (named by their title), the key list's rows (data-key), the key shown once in a copy row
const dialog = (page: Page, name: string | RegExp) => page.getByRole('dialog', { name })
const keyRow = (page: Page, name: string) => page.locator(`[data-key="${name}"]`)
const fresh = (page: Page) => page.getByTestId('key-fresh')
async function openNew(page: Page) {
  await page.getByTestId('settings-new-key').click()
  return dialog(page, '새 API 키')
}
async function make(page: Page) {
  const s = dialog(page, '새 API 키')
  await s.getByRole('button', { name: '키 만들기', exact: true }).click()
  await expect(s).toBeHidden() // the dialog now shows the key under its own title
  await expect(fresh(page)).toBeVisible()
}

test.afterEach(async ({ request }) => {
  await cleanUp(request)
})

test('keys: an answer that comes after the screen was left does not bring the key text back (A-21)', async ({
  page,
}) => {
  await openAi(page)
  const s = await openNew(page)
  await s.getByLabel('이름').first().fill(`${NAME}-late`)
  let release!: () => void
  const gate = new Promise<void>((r) => {
    release = r
  })
  let sent!: () => void
  const wasSent = new Promise<void>((r) => {
    sent = r
  })
  await page.route('**/api/keys', async (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    const res = await route.fetch()
    sent()
    await gate
    await route.fulfill({ response: res })
  })
  await s.getByRole('button', { name: '키 만들기', exact: true }).click()
  await wasSent
  // leave the screen inside the app while the dialog is open (it is kept alive): an address typed into
  // the open tab, as before — the dialog hides the menu from a click
  await page.evaluate(() => {
    location.hash = '#home'
  })
  await expect.poll(() => new URL(page.url()).pathname).toBe('/') // the router has left the screen (review 2)
  release()
  await page.waitForTimeout(1500)
  await menu(page, '설정')
  await page.getByRole('link', { name: 'AI·연동' }).click()
  await expect(page.getByRole('heading', { name: 'API 키', exact: true })).toBeVisible()
  await expect(fresh(page)).toHaveCount(0)
  expect(await page.content()).not.toMatch(/allot_[A-Za-z]{64}/)
})

test('keys: made and revoked while the proposal count is still loading, the list is read again; the first visit reads it once (A-22)', async ({
  page,
}) => {
  let release!: () => void
  const gate = new Promise<void>((r) => {
    release = r
  })
  await page.route(/\/api\/proposals/, async (route) => {
    await gate
    await route.continue()
  }) // the count never finishes until released
  const listCalls: string[] = []
  page.on('request', (r) => {
    if (r.method() === 'GET' && new URL(r.url()).pathname === '/api/keys') listCalls.push(r.url())
  })
  await openAi(page)
  await expect(page.getByText(/활성 \d+/).first()).toBeVisible()
  await page.waitForTimeout(500)
  expect(listCalls.length, 'one list request on the first visit').toBe(1)
  const s = await openNew(page)
  await s.getByLabel('이름').first().fill(`${NAME}-hold`)
  await make(page)
  await expect(keyRow(page, `${NAME}-hold`)).toBeVisible() // fresh list while counting
  await page.getByTestId('key-done').click()
  await page.getByRole('button', { name: `${NAME}-hold 키 관리` }).click()
  const manage = page.locator('[role="dialog"]')
  await manage.getByRole('button', { name: `${NAME}-hold 키 폐기` }).click()
  await manage.getByRole('button', { name: '폐기', exact: true }).click()
  await expect(keyRow(page, `${NAME}-hold`)).toHaveCount(0)
  release()
})
