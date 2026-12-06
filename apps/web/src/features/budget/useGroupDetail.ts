import { accountLine } from '@allot/core/budget-page'
import { lastBalance, maturityOf } from '@allot/core/calc'
import { computed, ref, watch } from 'vue'
import type { Ref } from 'vue'

import { t } from '../../i18n'
import { groupCsvRows } from '../../lib/budget-view'
import { downloadCsv } from '../../lib/csv'
import { fmtDate, fmtMoney } from '../../lib/display'
import { manLegend, monthShort } from '../../lib/format'
import { store } from '../../lib/store'
import type { GroupData } from './useGroupData'
import { type ViewDetail, type ViewRow } from './viewTypes'

// The chosen item, the aside beside the list and the CSV of the 저축 · 투자 page (GroupPage.vue).
export function useGroupDetail(d: GroupData, rows: Ref<ViewRow[]>) {
  const {
    group,
    saving,
    m,
    v,
    ym,
    monthName,
    ymText,
    year,
    items,
    reach,
    reachOf,
    ratio,
    proj,
    endOf,
    paid,
    weightOf,
    has,
  } = d
  // ---------- the chosen item and the aside ----------
  const selected = ref<string | null>(null)
  watch(
    rows,
    (r) => {
      if (!r.some((x) => x.id === selected.value)) selected.value = r[0]?.id ?? null
    },
    { immediate: true },
  )
  const detail = computed<ViewDetail | null>(() => {
    const a = items.value.find((x) => x.id === selected.value)
    if (!a) return null
    const amount = reachOf(a.id)?.amount ?? 0
    const rec = lastBalance(store.balances, a.id)
    const p = proj.value.get(a.id)
    const tip = (label: string, value: number) => `${label} · ${fmtMoney(value)}`
    const bars =
      rec && p
        ? [
            {
              label: v('legNowShort'),
              value: rec.amount,
              current: true,
              top: manLegend(rec.amount),
              tip: tip(v('nowOn', { date: fmtDate(rec.date) }), rec.amount),
            },
            ...p.slice(0, 5).map((x) => ({
              label: monthShort(Number(x.ym.slice(5, 7))),
              value: x.end,
              projected: true,
              top: manLegend(x.end),
              tip: tip(v('endOfMonth', { month: ymText(x.ym) }), x.end),
            })),
          ]
        : []
    const row = rows.value.find((r) => r.id === a.id)
    const end = endOf(a)
    const out: ViewDetail['rows'] = []
    if (saving) {
      const mt = maturityOf(a)
      out.push(
        { k: v('rowGoal'), v: has(a.goal) ? fmtMoney(a.goal) : v('noGoal') },
        { k: v('rowProg'), v: row?.goal?.label ?? '—' },
      )
      if (mt)
        out.push({
          k: t('budget.maturity.colWhen'),
          v: [
            ymText(mt.ym),
            a.afterMaturity?.trim()
              ? `${t('budget.maturity.colAfter')} ${a.afterMaturity.trim()}`
              : '',
          ]
            .filter(Boolean)
            .join(' · '),
        })
    } else {
      const w = weightOf(a.id)
      if (ratio.value)
        out.push(
          {
            k: v('rowTargetW'),
            v: w?.target === null || w?.target === undefined ? '—' : `${w.target}%`,
          },
          {
            k: v('rowNowW'),
            v: w?.now === null || w?.now === undefined ? v('nowUnknown') : `${w.now}%`,
          },
        )
      out.push(
        { k: v('rowYear', { year: year.value }), v: fmtMoney(paid.value.get(a.id) ?? 0) },
        {
          k: t('budget.editor.limit'),
          v: has(a.annualLimit) ? fmtMoney(a.annualLimit) : m('metaNoLimit'),
        },
      )
    }
    out.push({
      k: v('rowEnd', { month: monthName.value }),
      v: end === null ? '—' : fmtMoney(end),
      strong: true,
    })
    return {
      kicker: v('projKicker'),
      name: a.name,
      line: [accountLine(a), v('monthlyIs', { amount: fmtMoney(amount) })]
        .filter(Boolean)
        .join(' · '),
      bars,
      chartLabel: v('chartLabel', { name: a.name }),
      goal: has(a.goal)
        ? { value: a.goal, label: v('goalLine', { amount: manLegend(a.goal) }) }
        : undefined,
      legend: { solid: v('legNow'), projected: v('legProj'), goal: v('legGoal') },
      noChart: m('kpiNoRecord'),
      rows: out,
      editLabel: v('editName', { name: a.name }),
    }
  })

  // ---------- CSV ----------
  function exportCsv() {
    const H = (k: string) => v(`csv.${k}`)
    const head = {
      name: H('name'),
      kind: H('kind'),
      bank: H('bank'),
      last4: H('last4'),
      amount: H('amount'),
      ratio: H('ratio'),
      month: H('month'),
      from: H('from'),
      stop: H('stop'),
      rate: H('rate'),
      term: H('term'),
      goal: H('goal'),
      limit: H('limit'),
      afterMaturity: H('afterMaturity'),
      balance: H('balance'),
      end: H('end'),
      note: H('note'),
    }
    const list = reach.value.rows.map((r) => ({
      account: r.account,
      amount: r.amount,
      balance: lastBalance(store.balances, r.account.id)?.amount ?? null,
      end: endOf(r.account),
    }))
    downloadCsv(`allot-${group}-${ym.value}.csv`, groupCsvRows(head, list))
  }

  return { selected, detail, exportCsv }
}
