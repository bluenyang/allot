import { monthCtx, type MonthCtx } from '@allot/core/calc'
import type { MonthBasis, MonthNaming, Settings } from '@allot/core/data/types'
import { computed, type Ref } from 'vue'

import { monthLine } from '../../lib/month'
import { saveSettings, sessionScope, status, store } from '../../lib/store'
import { showToast } from '../../lib/toast'
import { g } from './text'

export type MonthAsk = { before: string; after: string; run: () => Promise<unknown> }

/** 달의 기준 (spec 018 S-3, S-4): a pick is asked first (the month names stay, their dates change), then saved. */
export function useMonthBasis(mbAsk: Ref<MonthAsk | null>) {
  const BASES = computed(() =>
    (['calendar', 'card', 'pay'] as const).map((id) => ({ id, label: g(`monthBases.${id}`) })),
  )
  const NAMINGS = computed(() =>
    (['auto', 'start', 'end'] as const).map((id) => ({ id, label: g(`monthNamings.${id}`) })),
  )
  const mbBasis = computed<MonthBasis>({
    get: () => store.settings.monthBasis ?? 'calendar',
    set: (v) => pickBasis(v),
  })
  const mbNaming = computed<MonthNaming>({
    get: () => store.settings.monthNaming ?? 'auto',
    set: (v) => askMonth({ monthNaming: v }),
  })
  const mbCard = computed(
    () => store.cards.find((x) => x.id === store.settings.monthBasisCardId) ?? null,
  )
  const mbCardId = computed<string>({
    get: () => mbCard.value?.id ?? '',
    set: (id) => askMonth({ monthBasisCardId: id || null }),
  })
  const mbCardOpts = computed(() => [
    ['', g('monthCardNone')] as const,
    ...store.cards.map(
      (x) =>
        [
          x.id,
          `${x.name}${x.last4 ? ` ${x.last4}` : ''} · ${x.usageFrom ? g('monthCardFrom', { n: x.usageFrom }) : g('monthCardNoUsage')}`,
        ] as const,
    ),
  ])
  const mbCardNote = computed(() =>
    !store.cards.length
      ? g('monthNoCards')
      : !mbCard.value
        ? g('monthPickCard')
        : mbCard.value.usageFrom == null
          ? g('monthCardEqual')
          : '',
  )
  const basisWith = (s: Settings): MonthCtx => monthCtx(s, store.cards, store.off ?? new Set())
  const mbNow = computed(() => monthLine(basisWith(store.settings)))
  const mbAuto = computed(() => {
    const ctx = basisWith({ ...store.settings, monthNaming: 'auto' })
    return ctx.basis === 'calendar'
      ? ''
      : g('monthNamingAuto', { day: ctx.day, which: g(`monthNamings.${ctx.naming}`) })
  })
  function askMonth(patch: Partial<Settings>) {
    mbAsk.value = {
      before: mbNow.value,
      after: monthLine(basisWith({ ...store.settings, ...patch })),
      run: async () => {
        const scope = sessionScope()
        try {
          await saveSettings(patch)
          if (scope.alive()) showToast(g('monthSaved'))
        } catch (e) {
          if (scope.alive()) showToast((e as Error).message || status.error, { error: true })
        }
      },
    }
  }
  function pickBasis(v: MonthBasis) {
    const patch: Partial<Settings> = { monthBasis: v }
    // a card basis starts with a card: the saved one, else the first card with a usage period, else the first card
    if (v === 'card' && !mbCard.value)
      patch.monthBasisCardId =
        (store.cards.find((x) => x.usageFrom != null) ?? store.cards[0])?.id ?? null
    askMonth(patch)
  }
  return { BASES, NAMINGS, mbBasis, mbNaming, mbCardId, mbCardOpts, mbCardNote, mbNow, mbAuto }
}
