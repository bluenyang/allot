import { ref } from 'vue'

/**
 * The Income page's open tab, outside the page: the shell re-creates the page when the month basis moves
 * (a changed pay day under the pay basis), and the tab must stay where the user was (controls never move).
 */
export type IncomeTab = 'got' | 'regular' | 'diff'
export const incomeTab = ref<IncomeTab>('got')
