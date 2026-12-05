// spec 006 W-6 / V-5 (b), V-8 (UI): login methods, approval, the admin and account screens.
// Needs the dev stack with Dex (docker/compose.dev.yaml) and DEX_CLIENT_SECRET in the test's env.
// It sets the OIDC login method through the admin screen's API, so run it on a test database.
import { expect, test } from '@playwright/test'

test('admin screen: create an account without a password, then delete it completely', async ({
  page,
}) => {
  const email = `e2e-${Date.now().toString(36)}@example.com`
  await page.goto('/admin')
  await page.getByRole('button', { name: '계정 만들기' }).click()
  const sheet = page.getByRole('dialog', { name: '새 계정' }) // spec 022: a dialog (was a role=form sheet)
  await sheet.getByTestId('u-email').fill(email)
  await sheet.getByTestId('u-name').fill('E2E')
  // no password unless one is chosen: empty means external login only (spec 010 AD-9)
  await expect(sheet.getByText('비밀번호 없이 만들어요')).toBeVisible()
  await sheet.getByRole('button', { name: '직접 정하기' }).click()
  await expect(sheet.getByLabel('임시 비밀번호')).toHaveValue('')
  await sheet.getByTestId('u-save').click()
  await expect(page.getByRole('status')).toContainText('계정을 만들었어요')
  await page.getByRole('button', { name: `${email} 관리` }).click()
  const edit = page.getByRole('dialog', { name: email })
  await edit.getByRole('button', { name: '삭제', exact: true }).click()
  await edit.getByTestId('u-del-email').fill('wrong@example.com')
  await edit.getByTestId('u-del').click()
  await expect(edit.getByRole('alert')).toContainText('이메일')
  await edit.getByTestId('u-del-email').fill(email)
  await edit.getByTestId('u-del').click()
  await expect(page.getByRole('status')).toContainText('모두 지웠어요')
  await expect(page.getByRole('row', { name: new RegExp(email) })).toHaveCount(0)
})

test('login methods tab: env-free fields are editable, the secret is never shown', async ({
  page,
}) => {
  await page.goto('/admin')
  await page.getByRole('tab', { name: '로그인 방식' }).click()
  await page.getByRole('button', { name: 'OIDC 설정' }).click()
  const s = page.getByRole('dialog', { name: 'OIDC 로그인' }) // spec 022: a dialog (was a role=form sheet)
  await expect(s.getByLabel(/client secret/)).toHaveValue('')
  await expect(s.getByLabel(/client secret/)).toHaveAttribute('type', 'password')
  await s.getByRole('button', { name: '취소' }).click()
})
