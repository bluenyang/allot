import type { Debt, EventState, PlanEvent } from '@allot/core/data/types'
import { whenShort, whenYears } from '@allot/core/event-when'
import { computed, ref } from 'vue'

import { lang, t } from '../../i18n'
import { monthShort } from '../../lib/format'
import { debtMethodLabel, eventKindLabel, rateText } from '../../lib/labels'
import { saveItem, store } from '../../lib/store'
import { stateLabel } from './labels'

const crossYear = (when: string) => /^\d{4}-\d{2}~\d{4}-\d{2}$/.test(when)
export const whenMonth = (when: string) => {
  if (crossYear(when)) return whenShort(when)
  const m = when.slice(5).split('~')
  return t('timeline.monthOf', {
    m: (lang.value === 'en' ? m.map((x) => monthShort(Number(x))) : m).join('~'),
  })
}
const NEXT: Record<EventState, EventState> = { todo: 'doing', doing: 'done', done: 'todo' }
export const stateAria = (s: EventState) =>
  t('timeline.stateAria', { state: stateLabel(s), next: stateLabel(NEXT[s]) })
export const cycle = (e: PlanEvent) =>
  saveItem('events', { ...e, state: NEXT[e.state] }).catch(() => {})
const firstLine = (s: string) => s.split('\n')[0] ?? ''
export const debtSub = (d: Debt) =>
  [rateText(d.rate), d.method && debtMethodLabel(d.method), firstLine(d.plan)]
    .filter(Boolean)
    .join(' · ')

/** 타임라인 (month plans): the filter, the filtered events by year. */
export function useTimelineModel() {
  const planKinds = computed(() => [...new Set(store.events.map((e) => e.kind as string))])
  const kindFilter = ref('')
  const kindOpts = computed(() => [
    ['', t('timeline.allCategories')] as const,
    ...planKinds.value.map((k) => [k, eventKindLabel(k)] as const),
  ])
  const hideDone = ref(false)
  const filtered = computed(() =>
    store.events.filter(
      (e) =>
        (!kindFilter.value || e.kind === kindFilter.value) &&
        (!hideDone.value || e.state !== 'done'),
    ),
  )
  const years = computed(() => {
    const map = new Map<string, PlanEvent[]>()
    // an event shows under every year its range covers (spec 013 S-18), in the order the years first appear
    for (const e of filtered.value)
      for (const y of whenYears(e.when)) map.set(y, [...(map.get(y) ?? []), e])
    return [...map.entries()]
  })
  const isFiltered = computed(() => !!kindFilter.value || hideDone.value)
  return { kindFilter, kindOpts, hideDone, filtered, years, isFiltered }
}
export type TimelineModel = ReturnType<typeof useTimelineModel>
