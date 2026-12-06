import type { PayBy } from '@allot/core/data/types'
import { computed, ref, type Ref } from 'vue'

import { t } from '../../../i18n'
import { downloadCsv } from '../../../lib/csv'
import { spendingCsvRows } from '../../../lib/spending-csv'
import type { GeneralRow, useGeneralRows } from './useGeneralRows'

type Rows = ReturnType<typeof useGeneralRows>

/** The 일반 tab's filters (scope, status, payment method, category), the rows they leave and the CSV of those. */
export function useGeneralFilters(rows: Rows, ymRef: Ref<string>) {
  const { general, mon, payName } = rows
  const rowList = rows.rows
  const scope = ref<'month' | 'all'>('month')
  const status = ref<'all' | 'plan' | 'paid' | 'cancelled'>('all')
  const pay = ref<'' | PayBy>('')
  const cat = ref('')
  const inScope = (r: GeneralRow) => scope.value === 'all' || r.shownYm === ymRef.value
  const inStatus = (r: GeneralRow, id: string) =>
    id === 'all' || (id === 'plan' ? r.st === 'planned' || r.st === 'billing' : r.st === id)
  const scopeOpts = computed(() => [
    {
      id: 'month' as const,
      label: t('spending.d22.scopeMonth', { month: mon(ymRef.value) }),
      count: rowList.value.filter((r) => r.shownYm === ymRef.value).length,
    },
    { id: 'all' as const, label: t('spending.d22.scopeAll'), count: rowList.value.length },
  ])
  const statusOpts = computed(() =>
    (['all', 'plan', 'paid', 'cancelled'] as const).map((id) => ({
      id,
      label: t(`spending.gen.filter.${id}` as 'spending.gen.filter.all'),
      count: rowList.value.filter((r) => inScope(r) && inStatus(r, id)).length,
    })),
  )
  const cats = computed(() =>
    [...new Set(general.value.map((s) => s.category))].sort((a, b) => a.localeCompare(b)),
  )
  const catSel = computed({
    get: () => (cats.value.includes(cat.value) ? cat.value : ''),
    set: (v: string) => {
      cat.value = v
    },
  }) // a category no spending has any more is no filter
  const shown = computed(() =>
    rowList.value.filter(
      (r) =>
        inScope(r) &&
        inStatus(r, status.value) &&
        (!pay.value || r.s.payBy === pay.value) &&
        (!catSel.value || r.s.category === catSel.value),
    ),
  )
  const payOpts = computed(() => [
    ['', t('spending.gen.payAll')] as const,
    ...(['card', 'salary', 'subs'] as const).map((p) => [p as '' | PayBy, payName(p)] as const),
  ])
  const catOpts = computed(() => [
    ['', t('spending.gen.catAll')] as const,
    ...cats.value.map((c) => [c, c] as const),
  ])
  /** The page's CSV button (spec 013 S-17): the spendings shown with these filters, one row per round. */
  function exportCsv() {
    downloadCsv(
      `allot-spending-general-${ymRef.value}.csv`,
      spendingCsvRows(shown.value.map((r) => r.s)),
    )
  }

  return {
    scope,
    status,
    pay,
    cat,
    scopeOpts,
    statusOpts,
    catSel,
    shown,
    payOpts,
    catOpts,
    exportCsv,
  }
}
