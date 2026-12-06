import { phaseAt, phaseNumbers, ymLabel } from '@allot/core/calc'
import { computed } from 'vue'

import type { MonthBand } from '../../../components/ui/MonthPicker.vue'
import { mark } from '../../../components/ui/tone'
import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { periodLabel } from '../../../lib/month'
import { store } from '../../../lib/store'
import type { FlowCore } from './useFlowCore'

const NO_PHASE = '-'

/** The head of the screen: the phase the month is in, the 구간 dropdown, the bar of where the money goes. */
export function useFlowHead(core: FlowCore) {
  const { ym, f, fig, payCard, ko, monthName, pick } = core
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
  /** The bar of where the money goes, in the four amounts' colours only (as 현황): 보냄 · 빠짐 · 여유. */
  // mock 2026-12-06: 보냄 split into what the receiving accounts spend this month (outgo cards) and what they keep or pass on
  const sentSpent = computed(() => {
    const x = f.value
    let spent = 0
    for (const a of x.accounts) {
      if (a.pay) continue
      const fromPay = x.links
        .filter((l) => l.to === a.id && l.from === x.pay && l.kind !== 'rest')
        .reduce((s, l) => s + l.amount, 0)
      if (!fromPay) continue
      const outgo = a.out.filter((l) => l.kind === 'outgo').reduce((s, l) => s + l.amount, 0)
      spent += Math.min(fromPay, outgo)
    }
    return Math.min(spent, fig.value.send)
  })
  const bar = computed(() =>
    [
      { label: ko.value ? '보내서 씀' : 'Sent, spent', value: sentSpent.value, color: mark('out') },
      {
        label: ko.value ? '보내서 둠' : 'Sent, kept',
        value: fig.value.send - sentSpent.value,
        color: mark('out'),
        dashed: true,
      },
      { label: t('dashboard.home.kpi.out'), value: fig.value.out, color: mark('spend') },
      {
        label: t('dashboard.home.kpi.rest'),
        value: Math.max(fig.value.rest, 0),
        color: mark('rest'),
      },
    ].filter((p) => p.value > 0),
  )
  const barLabel = computed(() =>
    t('mf.barLabel', {
      month: monthName.value,
      list: bar.value.map((p) => `${p.label} ${fmtMoney(p.value)}`).join(', ') || '—',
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
    barLabel,
    phaseRows,
    phaseOptions,
    phaseModel,
    phaseNote,
  }
}
export type FlowHead = ReturnType<typeof useFlowHead>
