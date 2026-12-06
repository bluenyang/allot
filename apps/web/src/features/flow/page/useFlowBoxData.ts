import {
  addYm,
  drawnOf,
  flowAt,
  lastBalance,
  needsHolidays,
  phaseAt,
  projectAccount,
  ymLabel,
} from '@allot/core/calc'
import { moneyFlow } from '@allot/core/money-flow'
import { computed } from 'vue'

import { fmtMoney } from '../../../lib/display'
import { monthShort } from '../../../lib/format'
import { offDays } from '../../../lib/holidays-lazy'
import { homeFigures } from '../../../lib/home'
import { store } from '../../../lib/store'
import type { FlowCore } from './useFlowCore'
import type { FlowHead } from './useFlowHead'
import type { FlowNames } from './useFlowNames'
import type { FlowPicked } from './useFlowPicked'

/** What the info box shows besides the lines: the month's lists, a phase, an account's forecast. */
export function useFlowBoxData(
  core: FlowCore,
  names: FlowNames,
  head: FlowHead,
  picked: FlowPicked,
) {
  const { f, ym, payCard } = core
  const { accountOf } = names
  const { numbers } = head
  const { pickedAccount, pickedPhase } = picked
  // nothing picked: 할 일, 이체 일정, 구간, 이번 달에 없음
  const absent = computed(() => drawnOf(flowAt(store, ym.value)).absent)
  const transfersThisMonth = computed(() =>
    f.value.accounts
      .flatMap((a) => a.out.filter((l) => l.kind === 'transfer').map((l) => ({ l, from: a })))
      .sort((a, b) => ((a.l.date ?? '') < (b.l.date ?? '') ? -1 : 1)),
  )
  const payTargets = computed(() =>
    payCard.value.out.filter((l) => (l.kind === 'target' || l.kind === 'group') && l.amount > 0),
  )
  // a phase
  const phaseView = computed(() => {
    const p = pickedPhase.value
    if (!p) return null
    const start = p.from < ym.value && (p.to === null || ym.value <= p.to) ? ym.value : p.from
    const before = phaseAt(store.phases, addYm(p.from, -1))
    const amounts = store.targets
      .filter((x) => Object.hasOwn(p.amounts, x.id))
      .map((x) => ({
        id: x.id,
        name: x.name,
        now: p.amounts[x.id] ?? 0,
        was: before && before.id !== p.id ? (before.amounts[x.id] ?? null) : null,
      }))
    const m = moneyFlow(store, start)
    const hf = homeFigures(m.money)
    return { p, no: numbers.value[p.id] ?? 0, start, amounts, fig: hf }
  })
  // an account: its forecast (six months from the month looked at, from its last record)
  const forecast = computed(() => {
    const a = pickedAccount.value
    const acc = a ? accountOf(a) : undefined
    if (!acc) return null
    const last = lastBalance(store.balances, acc.id)
    if (!last)
      return {
        last: null,
        bars: [] as { label: string; value: number; tip: string; current?: boolean }[],
      }
    const off = needsHolidays(store.settings, store.schedules)
      ? (offDays(
          store.holidaySets,
          `${addYm(last.date.slice(0, 7), -2)}-01`,
          `${addYm(ym.value, 8)}-01`,
        ) ?? new Set<string>())
      : new Set<string>()
    const from = ym.value < last.date.slice(0, 7) ? last.date.slice(0, 7) : ym.value
    const rows = projectAccount(acc, store, off, from, 6) ?? []
    return {
      last,
      bars: rows.map((r) => ({
        label: monthShort(Number(r.ym.slice(5))),
        value: Math.max(0, r.end),
        tip: `${ymLabel(r.ym)} ${fmtMoney(r.end)}`,
        current: r.ym === ym.value,
      })),
    }
  })
  /** what was really paid over the expected amounts from the account (spec 020 D-3): that much less stays in it */
  const actualOut = computed(() =>
    pickedAccount.value?.accountId
      ? (flowAt(store, ym.value).actualDiff[pickedAccount.value.accountId] ?? 0)
      : 0,
  )
  return { absent, transfersThisMonth, payTargets, phaseView, forecast, actualOut }
}
export type FlowBoxData = ReturnType<typeof useFlowBoxData>
