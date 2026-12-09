// Pure parts of the month picker: the 12 cells of a year and where the year floats in a dialog.
import { lang as appLang, t } from '../../i18n'
import { monthCell, monthFull } from './dates'

export interface MonthBand {
  color?: string
  note?: string
  noteColor?: string
  aria?: string
}
export interface MonthCellInput {
  year: number
  model: string
  now: string
  field?: boolean
  band?: (ym: string) => MonthBand | undefined
  changed?: (ym: string) => boolean
}
export function monthCells(p: MonthCellInput) {
  const lang = appLang.value
  return Array.from({ length: 12 }, (_, i) => {
    const ym = `${String(p.year).padStart(4, '0')}-${String(i + 1).padStart(2, '0')}`
    const b = p.field ? undefined : p.band?.(ym)
    const ch = !p.field && !!p.changed?.(ym)
    const note = ym === p.now ? t('kit.now') : (b?.note ?? (ch ? t('kit.changed') : ''))
    return {
      ym,
      label: monthCell(i + 1, lang),
      note,
      nfg: ym === p.now ? 'text-brand' : b?.note ? (b.noteColor ?? 'text-label') : 'text-label',
      band: b?.color ?? 'bg-transparent',
      on: ym === p.model,
      isNow: ym === p.now,
      aria:
        monthFull(ym, lang) +
        (b?.aria ? `, ${b.aria}` : '') +
        (note === t('kit.now') || note === t('kit.changed') ? `, ${note}` : ''),
    }
  })
}
/** in a dialog: fixed, under the field (above when there is more room there), inside the screen (board _mpk) */
export function placeYear(p: HTMLElement, box: HTMLElement) {
  const b = box.getBoundingClientRect()
  const vh = window.innerHeight
  const vw = document.documentElement.clientWidth
  const below = vh - b.bottom - 12
  p.style.top = `${Math.round(p.offsetHeight > below && b.top - 12 > below ? Math.max(8, b.top - 6 - p.offsetHeight) : b.bottom + 6)}px`
  p.style.left = `${Math.round(Math.max(8, Math.min(b.left, vw - 8 - p.offsetWidth)))}px`
}
