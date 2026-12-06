import { computed, reactive } from 'vue'

import { t } from '../../i18n'
import { incomeTab } from '../../lib/income-tab'
import { store } from '../../lib/store'
import { exportIncomeCsv } from './exportIncomeCsv'
import { useIncomeActions } from './useIncomeActions'
import { useIncomeHead } from './useIncomeHead'
import { useIncomeLines, useIncomeRows } from './useIncomeRows'
import { useIncomeSummary } from './useIncomeSummary'

/**
 * Everything the Income page and its sections show and do, as one reactive object (the refs unwrap in templates).
 * The tab lives outside the page (the shell re-creates the page when the month basis moves).
 */
export function useIncomePage() {
  const head = useIncomeHead()
  const lines = useIncomeLines()
  const rowsPart = useIncomeRows(head, lines)
  const { monthRows, zeroRows, rowName } = rowsPart
  const summary = useIncomeSummary(head, monthRows, lines.salaryRule)
  const actions = useIncomeActions(head, lines, rowName, monthRows, zeroRows)
  const exportCsv = () =>
    exportIncomeCsv(head.ym.value, rowsPart.rows.value, rowsPart.regular.value)
  const tabs = computed(() => [
    { id: 'got' as const, label: t('income.tabGot') },
    { id: 'regular' as const, label: t('income.tabRegular'), count: store.incomes.length + 1 },
    { id: 'diff' as const, label: t('income.tabDiff6') },
  ])
  return reactive({
    ...head,
    ...rowsPart,
    ...summary,
    ...actions,
    salaryName: lines.salaryName,
    tab: incomeTab,
    tabs,
    exportCsv,
  })
}

export type IncomeCtx = ReturnType<typeof useIncomePage>
