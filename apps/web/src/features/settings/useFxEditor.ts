import type { ForeignCurrency } from '@allot/core/data/types'
import { computed, ref } from 'vue'

import { lang } from '../../i18n'
import { normalCode } from '../../lib/currency'
import { money } from '../../lib/format'
import { deleteItem, saveCurrency, saveSettings, status, store } from '../../lib/store'
import type { FxRow } from './fx'
import { g } from './text'

/** The form of 통화 추가·수정: the draft, its texts and the calls; `close` runs when a call succeeded. */
export function useFxEditor(initial: FxRow | null, close: () => void) {
  const r = initial
  const isNew = !r
  const f = ref({
    id: r ? r.id : '',
    code: r ? r.code : '',
    fxRate: r ? r.rate : 0,
    fxBuffer: r ? r.buffer : store.settings.fxBuffer,
    auto: r ? r.auto : false,
    /** the rate this row had when the dialog opened */
    tabRate: r ? r.rate : (null as number | null),
  })
  const isUsd = computed(() => f.value.id === null)
  const code = computed(() => normalCode(f.value.code) || '—')
  const error = ref('')
  const busy = ref(false)
  const askDel = ref(false)
  const mode = computed<'auto' | 'manual'>({
    get: () => (f.value.auto ? 'auto' : 'manual'),
    set: (v) => {
      f.value.auto = v === 'auto'
    },
  })
  const MODES = computed(() => [
    { id: 'auto' as const, label: g('fxAuto') },
    { id: 'manual' as const, label: g('fxManual') },
  ])
  function curName(k: string) {
    try {
      return (
        new Intl.DisplayNames([lang.value === 'en' ? 'en' : 'ko'], { type: 'currency' }).of(k) ?? k
      )
    } catch {
      return k
    }
  }
  const foot = computed(() =>
    f.value.fxRate > 0
      ? g('fxFoot', {
          rate: money(f.value.fxRate * (1 + (f.value.fxBuffer || 0) / 100), {
            amountUnit: 'won',
            negative: store.preferences.negative,
            dateFormat: store.preferences.dateFormat,
          }),
        })
      : '',
  )

  async function run(fn: () => Promise<unknown>) {
    busy.value = true
    error.value = ''
    try {
      await fn()
      close()
    } catch (e) {
      error.value = (e as Error).message || status.error
    } finally {
      busy.value = false
    }
  }
  function save() {
    const x = f.value
    if (!(x.fxRate > 0)) return (error.value = g('badFx'))
    if (!(x.fxBuffer >= 0 && x.fxBuffer <= 100)) return (error.value = g('badBuffer'))
    if (x.id === null)
      return run(() => saveSettings({ fxRate: x.fxRate, fxBuffer: x.fxBuffer, fxAuto: x.auto }))
    const row: ForeignCurrency = {
      id: x.id,
      code: normalCode(x.code),
      rate: x.fxRate,
      buffer: x.fxBuffer,
      auto: x.auto,
    }
    return run(() => saveCurrency(row, x.tabRate))
  }
  function remove() {
    askDel.value = false
    const id = f.value.id
    if (id) void run(() => deleteItem('currencies', id))
  }
  return { f, isNew, isUsd, code, error, busy, askDel, mode, MODES, curName, foot, save, remove }
}
