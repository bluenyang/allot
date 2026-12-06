// spec 015 V-7: the OAuth screens. The consent screen (three permissions, the ones not asked for greyed, deny, the
// localhost warning, phone width), sign-in that continues to the consent screen (password; OIDC with Dex when
// DEX_CLIENT_SECRET is set), the connected apps in 설정 › AI·연동 with disconnect, the MCP address /mcp, and the switch
// in 관리 › 로그인 방식. Run on the test server (:15174): it turns external app connections on and registers fake apps.
// With ALLOT_OAUTH_ENABLED set on the server the switch is locked: the switch test then only checks that it is.
import { expect, test, type APIRequestContext } from '@playwright/test'

import { MARK } from './helpers'

type Switch = { enabled: boolean; locked: boolean; possible: boolean }

async function disconnectAll(request: APIRequestContext) {
  const r = (await (await request.get('/api/oauth-apps')).json()) as {
    apps: { clientId: string; name: string }[]
  }
  for (const a of r.apps.filter((x) => x.name.startsWith(MARK)))
    expect((await request.delete(`/api/oauth-apps/${encodeURIComponent(a.clientId)}`)).ok()).toBe(
      true,
    )
}

test.afterAll(async ({ request }) => {
  await disconnectAll(request)
})

test('관리 › 로그인 방식: the external app connection switch (locked when env sets it)', async ({
  page,
  request,
}) => {
  const cur = (await (await request.get('/api/admin/oauth')).json()) as Switch
  await page.goto('/admin')
  await page.getByRole('tab', { name: '로그인 방식' }).click()
  const sw = page.getByRole('switch', { name: '외부 앱이 OAuth로 연결하게 허용' })
  await expect(sw).toBeVisible()
  if (cur.locked) {
    await expect(sw).toBeDisabled()
    await expect(page.getByText('ALLOT_OAUTH_ENABLED')).toBeVisible()
    return
  }
  // the switch takes the server's answer, so it is pressed and its state waited for (spec 022)
  if (!cur.enabled) {
    await sw.click()
    await expect(page.getByRole('status')).toContainText('외부 앱 연결을 켰어요.')
  }
  // turning it off asks in a dialog first (spec 022; was the browser's confirm)
  await sw.click()
  await page.getByTestId('oauth-off-ok').click()
  await expect(sw).not.toBeChecked()
  await expect(page.getByRole('status')).toContainText('외부 앱 연결을 껐어요.')
  expect(((await (await request.get('/api/admin/oauth')).json()) as Switch).enabled).toBe(false)
  expect((await request.get('/.well-known/oauth-authorization-server')).status()).toBe(404)
  await sw.click()
  await expect(sw).toBeChecked()
  await expect(page.getByRole('status')).toContainText('외부 앱 연결을 켰어요.')
  if (!cur.enabled) {
    expect((await request.put('/api/admin/oauth', { data: { enabled: false } })).ok()).toBe(true)
  }
})
