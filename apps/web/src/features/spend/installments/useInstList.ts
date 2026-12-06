import { computed, ref } from 'vue'

import { t } from '../../../i18n'
import { downloadCsv } from '../../../lib/csv'
import { spendingCsvRows } from '../../../lib/spending-csv'
import { instCard } from './instCard'
import { useInstItems, type Item } from './instData'

/** The filters and the list (next round first; the ones with none last, latest ended first). */
export function useInstList(ym: () => string) {
  const { inst, items } = useInstItems(ym)
  const status = ref<'on' | 'done' | 'all'>('on')
  const how = ref<'' | 'installment' | 'split' | 'buffer'>('')
  const inStatus = (i: Item, id: string) => id === 'all' || (id === 'on' ? i.active : i.done)
  const statusOpts = computed(() =>
    (['on', 'done', 'all'] as const).map((id) => ({
      id,
      label: t(`spending.inst.filter.${id}` as 'spending.inst.filter.on'),
      count: items.value.filter((i) => inStatus(i, id)).length,
    })),
  )
  const howOpts = computed(() => [
    ['', t('spending.inst.how.all')] as const,
    ['installment', t('spending.inst.how.installment')] as const,
    ['split', t('spending.inst.how.split')] as const,
    ['buffer', t('spending.inst.how.buffer')] as const,
  ])
  const shown = computed(() =>
    items.value
      .filter((i) => inStatus(i, status.value) && (!how.value || i.s.how === how.value))
      .sort((a, b) => {
        const x = a.next?.date,
          y = b.next?.date
        if (x && y) return x < y ? -1 : x > y ? 1 : a.s.name.localeCompare(b.s.name)
        if (x || y) return x ? -1 : 1
        const p = a.last?.date ?? '',
          q = b.last?.date ?? ''
        return p < q ? 1 : p > q ? -1 : a.s.name.localeCompare(b.s.name)
      }),
  )
  const list = computed(() => shown.value.map(instCard))

  /** The page's CSV button (spec 013 S-17): the spendings shown with these filters, one row per round. */
  function exportCsv() {
    downloadCsv(
      `allot-spending-installments-${ym()}.csv`,
      spendingCsvRows(shown.value.map((i) => i.s)),
    )
  }
  return { inst, items, status, how, statusOpts, howOpts, shown, list, exportCsv }
}
