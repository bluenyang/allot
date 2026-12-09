import { limitTone, type LimitTone } from '@allot/core/budget-page'
import { addYm, lastBalance, maturityAmount, maturityOf } from '@allot/core/calc'
import { type Account } from '@allot/core/data/types'
import { groupSent } from '@allot/core/money-flow'
import { computed } from 'vue'

import { t } from '../../i18n'
import { nearestEvent, type GoalEvent } from '../../lib/budget-view'
import { fmtDate, fmtMoney } from '../../lib/display'
import { monthLong, monthShort } from '../../lib/format'
import { store } from '../../lib/store'
import { amountBars, partMeter } from '../../lib/tile-draw'
import { monthsAround, trendOf } from '../../lib/trend'
import type { GroupData } from './useGroupData'
import { type ViewTile } from './viewTypes'

// The number tiles of the 저축 · 투자 page (GroupPage.vue).
export function useGroupTiles(d: GroupData) {
  const {
    group,
    saving,
    m,
    v,
    nowYm,
    ym,
    monthName,
    ymText,
    items,
    reach,
    ratio,
    nextYm,
    nextDate,
    off,
    proj,
    paid,
    deposits,
    goalYm,
    weights,
    has,
  } = d
  // ---------- the tiles ----------
  const nextMonth = computed(() => groupSent(store, group, nextYm.value))
  /** 올해 넣은 돈 (the user, 2026-12-08: the tile said 360만 where the rows said 720만, the tile counting only what the
   * targets send): what went into the items in month index `i`, and from January to month `upTo`, as the rows count it */
  const monthIn = (i: number) => [...deposits.value.values()].reduce((s, by) => s + (by[i] ?? 0), 0)
  const yearTo = (upTo: number) =>
    Array.from({ length: upTo }, (_, i) => monthIn(i)).reduce((s, x) => s + x, 0)
  const sending = computed(() => reach.value.rows.filter((r) => r.amount > 0).length)
  const goalEvents = computed<GoalEvent[]>(() =>
    saving
      ? items.value.flatMap((a) => {
          const out: GoalEvent[] = []
          const gm = goalYm.value.get(a.id) ?? null
          if (gm && has(a.goal)) out.push({ id: a.id, ym: gm, kind: 'goal', amount: a.goal })
          const mt = maturityOf(a)
          if (mt)
            out.push({
              id: a.id,
              ym: mt.ym,
              kind: 'maturity',
              amount: maturityAmount(a, store, off.value, mt).amount,
            })
          return out
        })
      : [],
  )
  const tiles = computed<ViewTile[]>(() => {
    const sum = reach.value.sum
    const n = nextMonth.value
    const sent: ViewTile = {
      k: 'month',
      tone: 'out',
      label: v('tileSent'),
      value: fmtMoney(sum),
      // what this menu is sent each month: two months back and three ahead (2026-12-06)
      trend: trendOf(
        monthsAround(ym.value, 2).map((x) => ({
          ym: x,
          v: groupSent(store, group, x).sum,
        })),
        nowYm,
        `(${t('mf.expected')})`,
      ),
      sub: {
        text: v('sentSub', { n: sending.value, date: fmtDate(nextDate.value) }),
        tip: [
          m('kpiNext'),
          fmtDate(nextDate.value),
          m('kpiNextSub', {
            amount: fmtMoney(n.sum),
            n: n.rows.filter((r) => r.amount > 0).length,
          }),
        ].join(' · '),
      },
    }
    const list = items.value
    if (saving) {
      const withRec = list.filter((a) => proj.value.get(a.id))
      const at = (a: Account, i: number) => proj.value.get(a.id)?.[i]?.end ?? 0
      const nowBal = withRec.reduce(
        (s, a) => s + (lastBalance(store.balances, a.id)?.amount ?? 0),
        0,
      )
      const goals = withRec.filter((a) => has(a.goal))
      const near = nearestEvent(goalEvents.value, ym.value)
      const nearName = near ? (list.find((a) => a.id === near.id)?.name ?? '') : ''
      return [
        sent,
        withRec.length
          ? {
              k: 'end',
              tone: 'bal',
              label: v('tileEnd', { month: monthName.value }),
              value: fmtMoney(withRec.reduce((s, a) => s + at(a, 0), 0)),
              // the balance ahead: the twelve months the projection gives, from this month
              trend: trendOf(
                Array.from({ length: 12 }, (_, i) => ({
                  ym: addYm(ym.value, i),
                  v: withRec.reduce((s, a) => s + at(a, i), 0),
                })),
                nowYm,
                `(${t('mf.expected')})`,
              ),
              sub: {
                text: v('endSub', {
                  now: fmtMoney(nowBal),
                  year: fmtMoney(withRec.reduce((s, a) => s + at(a, 11), 0)),
                }),
                tip: [
                  m('kpiSavedSub', { n: withRec.length }),
                  m('kpiYearSub', { ym: addYm(ym.value, 11) }),
                ].join(' · '),
              },
            }
          : {
              k: 'end',
              tone: 'bal',
              label: v('tileEnd', { month: monthName.value }),
              value: '—',
              sub: m('kpiNoRecord'),
              meter: partMeter(0, 0, m('kpiNoRecord')),
            },
        goals.length
          ? {
              k: 'goal',
              // a neutral, not 여유's colour: what the goals still need is not money left over (design review
              // 2026-12-09)
              tone: 'bal',
              label: m('kpiGoal'),
              value: fmtMoney(goals.reduce((s, a) => s + Math.max(0, a.goal! - at(a, 0)), 0)),
              sub: m('kpiGoalSub', { n: goals.length }),
              // how far the goals are reached this month
              meter: partMeter(
                goals.reduce((s, a) => s + Math.min(a.goal!, Math.max(0, at(a, 0))), 0),
                goals.reduce((s, a) => s + a.goal!, 0),
                m('kpiGoalSub', { n: goals.length }),
              ),
            }
          : {
              k: 'goal',
              // a neutral, not 여유's colour: what the goals still need is not money left over (design review
              // 2026-12-09)
              tone: 'bal',
              label: m('kpiGoal'),
              value: m('kpiGoalNone'),
              sub: m('kpiGoalNoneSub'),
              meter: partMeter(0, 0, m('kpiGoalNoneSub')),
            },
        near
          ? {
              k: 'near',
              tone: 'bal',
              label: v('tileNear'),
              value: ymText(near.ym),
              sub: v(near.kind === 'goal' ? 'nearGoal' : 'nearMaturity', {
                name: nearName,
                amount: fmtMoney(near.amount),
              }),
              // that account's balance this month against the amount it reaches
              meter: (() => {
                const a = list.find((x) => x.id === near.id)
                const now = a ? Math.max(0, at(a, 0)) : 0
                return partMeter(
                  Math.min(now, near.amount),
                  near.amount,
                  `${nearName} ${fmtMoney(now)} / ${fmtMoney(near.amount)}`,
                )
              })(),
            }
          : {
              k: 'near',
              tone: 'bal',
              label: v('tileNear'),
              value: '—',
              sub: v('nearNone'),
              meter: partMeter(0, 0, v('nearNone')),
            },
      ]
    }
    const differs = n.sum !== sum
    sent.sub = differs
      ? {
          text: v('fromNext', {
            month: monthLong(Number(nextYm.value.slice(5, 7))),
            amount: fmtMoney(n.sum),
          }),
          tip: (sent.sub as { tip: string }).tip,
        }
      : sent.sub
    const w = weights.value
    const gapName = w.gap ? (list.find((a) => a.id === w.gap!.id)?.name ?? '') : ''
    const limited = list.filter((a) => has(a.annualLimit))
    const tones = new Set(limited.map((a) => limitTone(paid.value.get(a.id) ?? 0, a.annualLimit!)))
    const worst: LimitTone = tones.has('over') ? 'over' : tones.has('near') ? 'near' : 'ok'
    const limitTip = limited
      .map((a) => `${a.name} ${fmtMoney(paid.value.get(a.id) ?? 0)} / ${fmtMoney(a.annualLimit!)}`)
      .join('\n')
    return [
      sent,
      {
        k: 'year',
        tone: 'out',
        label: v('tileYear'),
        // the whole year, January to December, as the rows' 올해 and the detail count it (review #88 I-4, the user
        // 2026-12-09)
        value: fmtMoney(yearTo(12)),
        sub: v('yearSub', { m: 12 }),
        // what goes into the items each month of this year (the rows' and the limit's money)
        bars: amountBars(
          Array.from({ length: 12 }, (_, i) => ({
            name: monthShort(i + 1),
            v: monthIn(i),
          })),
          v('tileYear'),
        ),
      },
      !ratio.value
        ? {
            k: 'weight',
            tone: 'bal',
            label: v('tileWeight'),
            value: '—',
            sub: v('weightAmount'),
            meter: partMeter(0, 0, v('weightAmount')),
          }
        : w.missing.length
          ? {
              k: 'weight',
              tone: 'bal',
              label: v('tileWeight'),
              value: '—',
              sub: v('weightMissing', { n: w.missing.length }),
              meter: partMeter(0, 0, v('weightMissing', { n: w.missing.length })),
            }
          : w.gap
            ? {
                k: 'weight',
                tone: 'bal',
                label: v('tileWeight'),
                value: v('gapValue', {
                  pp: `${w.gap.pp > 0 ? '+' : w.gap.pp < 0 ? '−' : '±'}${Math.abs(w.gap.pp)}`,
                }),
                sub:
                  w.gap.pp === 0
                    ? v('gapNone')
                    : v(w.gap.pp > 0 ? 'gapMore' : 'gapLess', { name: gapName }),
                // how close the weights are: 100% = on target, less as the largest gap grows
                meter: partMeter(
                  Math.max(0, 100 - Math.abs(w.gap.pp)),
                  100,
                  w.gap.pp === 0
                    ? v('gapNone')
                    : v(w.gap.pp > 0 ? 'gapMore' : 'gapLess', { name: gapName }),
                ),
              }
            : {
                k: 'weight',
                tone: 'bal',
                label: v('tileWeight'),
                value: '—',
                sub: v('weightNone'),
                meter: partMeter(0, 0, v('weightNone')),
              },
      limited.length
        ? {
            k: 'limit',
            tone: 'bal',
            label: m('kpiLimit'),
            value: m(worst === 'over' ? 'limitOver' : worst === 'near' ? 'limitNear' : 'limitOk'),
            sub: { text: m('kpiLimitSub', { n: limited.length }), tip: limitTip },
            warn: worst === 'over' ? m('limitOver') : undefined,
            // this year's payments against the limits
            meter: partMeter(
              limited.reduce((s, a) => s + (paid.value.get(a.id) ?? 0), 0),
              limited.reduce((s, a) => s + a.annualLimit!, 0),
              limitTip,
            ),
          }
        : {
            k: 'limit',
            tone: 'bal',
            label: m('kpiLimit'),
            value: m('kpiLimitNone'),
            sub: m('kpiLimitNoneSub'),
            meter: partMeter(0, 0, m('kpiLimitNoneSub')),
          },
    ]
  })

  return { tiles }
}
