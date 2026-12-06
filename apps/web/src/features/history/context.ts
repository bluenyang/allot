import { inject, provide, type InjectionKey } from 'vue'

import type { HistoryData } from './useHistoryData'
import type { HistoryFilters } from './useHistoryFilters'
import type { HistoryText } from './useHistoryText'
import type { useRevert } from './useRevert'

/** What the 변경 내역 screen's parts share: the loaded sets, the filters, the wording and the revert dialog. */
export interface HistoryPage {
  today: string
  data: HistoryData
  filters: HistoryFilters
  text: HistoryText
  revert: ReturnType<typeof useRevert>
}
const KEY: InjectionKey<HistoryPage> = Symbol('history-page')
export const provideHistoryPage = (page: HistoryPage) => provide(KEY, page)
export function useHistoryPage(): HistoryPage {
  const page = inject(KEY)
  if (!page) throw new Error('useHistoryPage outside the 변경 내역 screen')
  return page
}
