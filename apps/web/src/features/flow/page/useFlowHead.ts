import { phaseAt, phaseNumbers, ymLabel } from '@allot/core/calc'
import { computed } from 'vue'

import type { MonthBand } from '../../../components/ui/MonthPicker.vue'
import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { periodLabel } from '../../../lib/month'
import { monthBar } from '../../../lib/month-bar'
import { store } from '../../../lib/store'
import type { FlowCore } from './useFlowCore'

const NO_PHASE = '-'

/** The head of the screen: the phase the month is in, the 구간 dropdown, the bar of where the money goes. */
export function useFlowHead(core: FlowCore) {
  const { ym, f, fig, payCard, monthName, pick } = core
  const numbers = computed(() => phaseNumbers(store.phases))
  const phase = computed(() => phaseAt(store.phases, ym.value))
  const phaseText = computed(() =>
    phase.value
      ? t('flow.phaseChip', { n: numbers.value[phase.value.id] ?? 0, name: phase.value.name })
      : t('shell.outOfPhase'),
  )
  const period = computed(() => periodLabel(ym.value))
  const band = (m: string): MonthBand | undefined => {
    const p = store.phases.find((x) => x.from <= m && (x.to === null || x.to >= m))
    if (!p) return undefined
    const n = numbers.value[p.id] ?? 0
    const two = n % 2 === 0
    return {
      color: two ? 'bg-brand' : 'bg-neutral',
      note: p.from === m ? t('flow.phaseChip', { n, name: '' }).trim() : undefined,
      noteColor: two ? 'text-brand' : 'text-ink-2',
      aria: t('flow.phaseChip', { n, name: p.name }),
    }
  }
  const sentCount = computed(
    () =>
      payCard.value.out.filter(
        (l) => (l.kind === 'target' || l.kind === 'group' || l.kind === 'transfer') && l.amount > 0,
      ).length,
  )
  /**
   * The bar of where the month's money ends up, the same as 현황's: one builder (`monthBar`, src/lib/month-bar.ts) and one
   * part (OverBar) — 지출 · 저축 · 여유 by what is left in each account, 여유 past 들어옴 hatched (design review
   * 2026-12-09: the flow page dropped a 여유 below zero and drew a short month as a whole one).
   */
  /** 들어옴 of the bar: the flow's own, so a take-home tried on this screen (`payTry`) moves it with the cards (review #88 I-1) */
  const barIn = computed(() => f.value.totals.in)
  const mb = computed(() => monthBar(f.value, barIn.value))
  const bar = computed(() => mb.value.parts)
  const barRest = computed(() => mb.value.rest)
  const barRestTip = computed(() => mb.value.restTip)
  const barLabel = computed(() =>
    t('mf.barLabel', {
      month: monthName.value,
      list: [
        ...bar.value,
        { label: t('flow.cat.rest'), value: barRest.value },
        ...(mb.value.short > 0
          ? [{ label: t('dashboard.home.d22.over'), value: mb.value.short }]
          : []),
      ]
        .map((p) => `${p.label} ${fmtMoney(p.value)}`)
        .join(', '),
    }),
  )
  const phaseRows = computed(() =>
    [...store.phases]
      .sort((a, b) => (numbers.value[a.id] ?? 0) - (numbers.value[b.id] ?? 0))
      .map((p) => ({
        p,
        no: numbers.value[p.id] ?? 0,
        now: p.from <= ym.value && (p.to === null || ym.value <= p.to),
      })),
  )
  // ---------- the 구간 toolbar: a phase picked goes to it (its first month, unless the month shown is in it) ----------
  const phaseOptions = computed(() => [
    ...(phase.value ? [] : [[NO_PHASE, t('shell.outOfPhase')] as const]),
    ...phaseRows.value.map(
      (r) =>
        [
          r.p.id,
          `${t('payroll.phaseNo', { n: r.no })} ${r.p.name} · ${ymLabel(r.p.from)} ~ ${r.p.to ? ymLabel(r.p.to) : t('flow.ongoing')}`,
        ] as const,
    ),
  ])
  const phaseModel = computed({
    get: () => phase.value?.id ?? NO_PHASE,
    set: (id: string) => {
      const p = store.phases.find((x) => x.id === id)
      if (!p) return
      if (!(p.from <= ym.value && (p.to === null || ym.value <= p.to))) ym.value = p.from
      pick.value = `ph:${p.id}`
    },
  })
  const phaseNote = computed(() =>
    phase.value ? t('mf.phaseNote', { amount: fmtMoney(fig.value.send) }) : t('mf.phaseNone'),
  )
  return {
    NO_PHASE,
    numbers,
    phase,
    phaseText,
    period,
    band,
    sentCount,
    bar,
    barIn,
    barRest,
    barRestTip,
    barLabel,
    phaseRows,
    phaseOptions,
    phaseModel,
    phaseNote,
  }
}
export type FlowHead = ReturnType<typeof useFlowHead>
