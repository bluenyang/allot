// spec 005 V-10 (W-4): the change history shows a save as one entry and can revert it.
import { expect, test } from '@playwright/test'

import { choose } from './helpers'

test('history (A-18): a filter that matches nothing in the loaded page does not claim there is nothing while older changes exist', async ({
  page,
}) => {
  await page.goto('/history')
  const list = page.getByRole('list', { name: '변경 목록' })
  await expect(list.getByRole('listitem').first()).toBeVisible()
  const more = page.getByRole('button', { name: '더 보기', exact: true })
  test.skip(!(await more.isVisible()), 'fewer changes than one page on this stack')
  await expect(page.getByText(/^불러온 변경 중 \d+개/)).toBeVisible()
  for (const label of ['공휴일 세트', '부채', '분배 대상', '구간 금액']) {
    await choose(page.getByRole('button', { name: /^항목 종류:/ }), { label })
    if ((await list.getByRole('listitem').count()) === 0) {
      await expect(page.locator('[data-more]')).toContainText('불러온 변경에는')
      await expect(more).toBeVisible()
      return
    }
  }
  test.skip(true, 'every candidate kind has a change in the first page')
})
