import type { ForeignCurrency, Settings } from '@allot/core/data/types'
import { computed, ref } from 'vue'

import { lang, te } from '../../i18n'
import { api } from '../../lib/api'
import { currencyUses, rateNum } from '../../lib/currency'
import { sessionScope, status, store } from '../../lib/store'
import { showToast } from '../../lib/toast'
import type { FxRow } from './fx'
import { c, g } from './text'

/** 통화 (spec 013 S-23, A-35, A-39): the rows, their texts and "지금 갱신". */
export function useFxRows() {
  const fxRows = computed<FxRow[]>(() => [
    {
      id: null,
      code: 'USD',
      rate: store.settings.fxRate,
      buffer: store.settings.fxBuffer,
      auto: !!store.settings.fxAuto,
      autoAt: store.settings.fxAutoAt,
      autoError: store.settings.fxAutoError,
    },
    ...store.currencies.map((x) => ({
      id: x.id,
      code: x.code,
      rate: x.rate,
      buffer: x.buffer,
      auto: x.auto,
      autoAt: x.autoAt,
      autoError: x.autoError,
    })),
  ])
  function curName(code: string) {
    try {
      return (
        new Intl.DisplayNames([lang.value === 'en' ? 'en' : 'ko'], { type: 'currency' }).of(code) ??
        code
      )
    } catch {
      return code
    }
  }
  function usesText(code: string) {
    const u = currencyUses(code, store.subscriptions, store.planChanges, store.spendings)
    if (!u.subs && !u.spendings) return g('fxNoUses')
    if (!u.spendings) return c('usesSubs', { n: u.subs })
    if (!u.subs) return c('usesSpendings', { n: u.spendings })
    return c('uses', u)
  }
  const atText = (iso: string) =>
    new Date(iso).toLocaleString(lang.value === 'en' ? 'en-US' : 'ko-KR', {
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: store.preferences.timezone || undefined,
    })
  function whyText(e: string) {
    const http = /^http_(\d+)$/.exec(e)
    if (http) return c('why.http', { status: http[1]! })
    return te(`currency.why.${e}`) ? c(`why.${e}`) : e
  }
  function modeText(r: FxRow) {
    if (!r.auto) return c('manual')
    if (r.autoError) return c('autoFailed')
    return r.autoAt ? c('autoAt', { at: atText(r.autoAt) }) : c('autoNever')
  }
  const rateText = (r: FxRow) => c('rate', { rate: rateNum(r.rate), code: r.code })
  const anyAuto = computed(() => fxRows.value.some((r) => r.auto))
  const refreshing = ref(false)
  // "지금 갱신": the signed-in user's automatic rates now (POST /api/currencies/refresh); the store takes the answer.
  async function refreshFx() {
    const scope = sessionScope()
    refreshing.value = true
    try {
      const r = await api<{ settings: Settings; currencies: ForeignCurrency[]; off: boolean }>(
        'POST',
        '/api/currencies/refresh',
      )
      scope.ifCurrent(() => {
        store.settings = r.settings
        store.currencies = r.currencies
        showToast(r.off ? c('refreshOff') : c('refreshed'), r.off ? { error: true } : undefined)
      })
    } catch (e) {
      if (scope.alive()) showToast((e as Error).message || status.error, { error: true })
    } finally {
      refreshing.value = false
    }
  }
  return { fxRows, curName, usesText, whyText, modeText, rateText, anyAuto, refreshing, refreshFx }
}
