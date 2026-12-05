import type { Phase } from '../../data/types'
import { t } from '../../i18n'
import { phaseNumbers } from '../../lib/calc'
// The month picker's band under each month on 생활 · 저축 · 투자 (as 현황's and 수입's): the phase the month belongs to,
// its number on the month it starts.
import type { MonthBand } from '../ui/MonthPicker.vue'

export function bandOf(phases: Phase[], m: string): MonthBand | undefined {
  const p = phases.find((x) => x.from <= m && (x.to === null || x.to >= m))
  if (!p) return undefined
  const n = phaseNumbers(phases)[p.id] ?? 0
  const two = n % 2 === 0
  return {
    color: two ? 'var(--brand)' : 'var(--c-none)',
    note: p.from === m ? t('flow.phaseChip', { n, name: '' }).trim() : undefined,
    noteColor: two ? 'var(--brand)' : 'var(--ink-2)',
    aria: t('flow.phaseChip', { n, name: p.name }),
  }
}
