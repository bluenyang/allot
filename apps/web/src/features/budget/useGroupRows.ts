import {
  accountLine,
  baseAmount,
  limitTone,
  pctOf,
  shareOf,
  sumStatus,
} from '@allot/core/budget-page'
import { maturityOf, monthsBetween } from '@allot/core/calc'
import { type Account } from '@allot/core/data/types'
import { computed } from 'vue'

import { t } from '../../i18n'
import { fmtMoney } from '../../lib/display'
import { rateText } from '../../lib/labels'
import type { GroupData } from './useGroupData'
import { type ViewRow, type StatusTone } from './viewTypes'

// The item list of the 저축 · 투자 page: the rows, the sum line and the 합계 status (GroupPage.vue).
export function useGroupRows(d: GroupData) {
  const {
    saving,
    m,
    v,
    cat,
    ym,
    ymText,
    g,
    reachOf,
    phase,
    numbers,
    adjust,
    ratio,
    endOf,
    paid,
    goalYm,
    weightOf,
    has,
    toneOf,
  } = d
  // ---------- the list ----------
  const rows = computed<ViewRow[]>(() =>
    g.value.rows.map(({ account: a, amount }) => {
      const tags = [
        a.kind ?? '',
        ...(a.from && a.from > ym.value ? [t('budget.fromMonth', { ym: a.from })] : []),
        ...(a.stopFrom ? [t('budget.stopped', { ym: a.stopFrom })] : []),
      ].filter(Boolean)
      const base = baseAmount(a, phase.value)
      const end = endOf(a)
      // the flow sends this account something else than the menu's own figure: that is what it gets (F-2)
      const s = reachOf(a.id)
      const flowSays = !!s && s.amount !== s.own
      const row: ViewRow = {
        id: a.id,
        name: a.name,
        tags,
        acct: accountLine(a) || '—',
        end: end === null ? '—' : fmtMoney(end),
        amount: flowSays
          ? fmtMoney(s.amount)
          : ratio.value
            ? fmtMoney(amount)
            : fmtMoney(base.amount),
        amountSub: ratio.value
          ? `${pctOf(a.ratio ?? 0)}%${flowSays ? ` · ${t('mf.title')}` : ''}`
          : flowSays
            ? t('mf.title')
            : base.phased && phase.value
              ? t('budget.phaseAmount', { n: numbers.value[phase.value.id] ?? 0 })
              : t('budget.monthly'),
      }
      if (saving) {
        row.sub =
          [a.rate ? rateText(a.rate) : '', a.term ?? '', a.note ?? '']
            .filter(Boolean)
            .join(' · ') || undefined
        row.goal = savingGoal(a)
      } else {
        const p = paid.value.get(a.id) ?? 0
        row.sub = [
          has(a.annualLimit)
            ? m('progLimit', {
                paid: fmtMoney(p),
                limit: fmtMoney(a.annualLimit),
                pct: Math.round(shareOf(p, a.annualLimit)),
              })
            : m('progYear', { paid: fmtMoney(p) }),
          a.note ?? '',
        ]
          .filter(Boolean)
          .join(' · ')
        row.goal = investGoal(a)
      }
      return row
    }),
  )
  function savingGoal(a: Account): ViewRow['goal'] {
    const mt = maturityOf(a)
    const text =
      [
        has(a.goal) ? m('metaGoal', { amount: fmtMoney(a.goal) }) : '',
        mt ? v('maturityAt', { ym: ymText(mt.ym) }) : '',
      ]
        .filter(Boolean)
        .join(' · ') || v('noGoal')
    const cur = endOf(a)
    if (has(a.goal) && cur !== null) {
      const gm = goalYm.value.get(a.id) ?? null
      return {
        text,
        w: shareOf(cur, a.goal),
        label: [
          `${Math.round(shareOf(cur, a.goal))}%`,
          gm ? v('goalBy', { month: ymText(gm) }) : '',
        ]
          .filter(Boolean)
          .join(' · '),
      }
    }
    if (mt) {
      const done = Math.max(0, Math.min(mt.months, monthsBetween(a.from!, ym.value) + 1))
      return {
        text,
        w: mt.months ? (done / mt.months) * 100 : null,
        label: v('rounds', { n: done, total: mt.months }),
      }
    }
    return {
      text,
      w: null,
      label: cur === null ? m('progNoRecord') : m('progSaved', { cur: fmtMoney(cur) }),
    }
  }
  function investGoal(a: Account): ViewRow['goal'] {
    if (ratio.value) {
      const w = weightOf(a.id)
      const tgt = w?.target ?? null
      return {
        text: tgt === null ? v('noTargetW') : v('targetW', { pct: tgt }),
        w: w?.now ?? null,
        label:
          w?.now !== null && w?.now !== undefined
            ? v('nowVsTarget', { now: w.now, target: tgt ?? 0 })
            : v('nowUnknown'),
      }
    }
    const p = paid.value.get(a.id) ?? 0
    if (!has(a.annualLimit))
      return { text: m('metaNoLimit'), w: null, label: m('progYear', { paid: fmtMoney(p) }) }
    const tone = toneOf(limitTone(p, a.annualLimit))
    return {
      text: m('metaLimit', { amount: fmtMoney(a.annualLimit) }),
      w: shareOf(p, a.annualLimit),
      label: m('progLimit', {
        paid: fmtMoney(p),
        limit: fmtMoney(a.annualLimit),
        pct: Math.round(shareOf(p, a.annualLimit)),
      }),
      warn: !!tone,
    }
  }
  // The list's summary — the sum line (항목 n개 · 합 / 비율 합 · 합 / total), 합계 and its status — is the split of the
  // menu target's amount over the items: one figure, the menu's own (`groupAt`), never the flow's (review PR #81 RR-1).
  const sumLine = computed(() =>
    ratio.value
      ? t('budget.sumRatio', {
          pct: pctOf(g.value.ratioSum),
          sum: fmtMoney(g.value.sum),
          total: fmtMoney(g.value.total),
        })
      : t('budget.sumItems', { n: rows.value.length, amount: fmtMoney(g.value.sum) }),
  )
  const total = computed(() => {
    const s = sumStatus(g.value, phase.value)
    const c = cat.value
    const [msg, tone]: [string, StatusTone] =
      adjust.value && !ratio.value
        ? g.value.sum > 0
          ? [t('budget.status.adjusted', { amount: fmtMoney(adjust.value.amount) }), 'ok']
          : [t('budget.status.adjustedNoItem', { amount: fmtMoney(adjust.value.amount) }), 'warn']
        : s.code === 'noTarget'
          ? [t('budget.status.noTarget', { cat: c }), 'warn']
          : s.code === 'noPhase'
            ? [t('budget.status.noPhase'), 'warn']
            : s.code === 'same'
              ? [t(s.ratio ? 'budget.status.sameRatio' : 'budget.status.same', { cat: c }), 'ok']
              : s.code === 'under'
                ? [t('budget.status.under', { amount: fmtMoney(s.amount) }), 'warn']
                : s.code === 'over'
                  ? [t('budget.status.over', { amount: fmtMoney(s.amount), cat: c }), 'bad']
                  : s.code === 'ratioUnder'
                    ? [t('budget.status.ratioUnder', { pct: s.pct, rest: s.rest }), 'warn']
                    : s.code === 'ratioOver'
                      ? [t('budget.status.ratioOver', { pct: s.pct, over: s.over }), 'bad']
                      : [t('budget.status.living'), 'muted']
    return { amount: fmtMoney(g.value.sum), msg, tone }
  })

  return { rows, sumLine, total }
}
