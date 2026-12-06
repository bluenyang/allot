import type { Account } from '@allot/core/data/types'
import { computed } from 'vue'

import { t } from '../../i18n'
import { store } from '../../lib/store'
import { maturityOff, maturityRows, readMaturity } from './maturityRows'

// The rows, the unread names and the columns of MaturityTable (the work is in ./maturityRows).
export function useMaturity(props: { items: Account[]; now: string }) {
  const read = computed(() => readMaturity(props.items))
  const unread = computed(() => read.value.filter((x) => !x.m).map((x) => x.a.name))
  const off = computed<ReadonlySet<string>>(() => maturityOff(read.value, props.now, store))
  const rows = computed(() => maturityRows(read.value, props.now, store, off.value))
  const columns = computed(() => [
    { key: 'ym' as const, label: t('budget.maturity.colWhen') },
    { key: 'name' as const, label: t('budget.maturity.colName') },
    { key: 'amount' as const, label: t('budget.maturity.colAmount'), right: true },
    { key: 'after' as const, label: t('budget.maturity.colAfter') },
  ])
  return { unread, rows, columns }
}
