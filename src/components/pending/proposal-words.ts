// The words of a proposal's card in 대기 중인 변경 (spec 022 R-4, the design's card): its area, its one before → after,
// when it applies and what it does to 여유. The rules are pure (src/lib/change-view.ts); this words them with the
// state's names (src/lib/proposals.ts).
import { t } from '../../i18n'
import { applyWhen, areasOf, changePair, remainderEffect } from '../../lib/change-view'
import { fmtDate, fmtMoney } from '../../lib/display'
import {
  monthLabel,
  worded,
  type MonthPreview,
  type Proposal,
  type RowChange,
} from '../../lib/proposals'

export const HIDDEN = new Set(['userId', 'seq', 'id'])

export const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${fmtMoney(Math.abs(n))}`
/** 여유 that grows reads in 여유's ink, one that shrinks in the warning ink. */
export const deltaInk = (d: number) =>
  d > 0 ? 'var(--rest-ink)' : d < 0 ? 'var(--warn-ink)' : 'var(--ink-3)'

/** "지출", or "지출 외 1곳" for a proposal that changes rows in several areas. */
export function areaText(rows: readonly RowChange[]): string {
  const a = areasOf(rows.map((r) => r.table))
  if (!a.length) return ''
  const first = t(`history.area.${a[0]!}`)
  return a.length > 1 ? t('pending.areaMany', { area: first, n: a.length - 1 }) : first
}

/** The from → to of the card, or, when there is none, a line that says how much changes. */
export function pairOf(rows: readonly RowChange[]): {
  diff?: { from: string; to: string }
  count?: string
} {
  const p = changePair(rows, HIDDEN)
  if (!p) return {}
  const c = rows[0]!
  if (p.kind === 'pair')
    return {
      diff: {
        from: worded(p.field, p.b, c.before, c.table),
        to: worded(p.field, p.a, c.after, c.table),
      },
    }
  if (p.kind === 'insert')
    return {
      diff: {
        from: t('history.none'),
        to: p.field ? worded(p.field, p.a, c.after, c.table) : t('history.added'),
      },
    }
  if (p.kind === 'delete')
    return {
      diff: {
        from: p.field ? worded(p.field, p.b, c.before, c.table) : t('history.none'),
        to: t('history.removed'),
      },
    }
  return { count: t(p.kind === 'fields' ? 'history.fieldsN' : 'history.rowsN', { n: p.n }) }
}

/** "2027. 01부터", "2026. 12만", or "확인하면 바로 적용". */
export function applyText(rows: readonly RowChange[]): string {
  const w = applyWhen(rows)
  if (!w) return t('pending.applyNow')
  const when = w.at.length === 10 ? fmtDate(w.at) : monthLabel(w.at)
  return t(w.kind === 'from' ? 'pending.applyFrom' : 'pending.applyMonth', { when })
}

/** The first month whose 여유 moves: "2027. 01 여유 −₩520,000" in its colour; else 여유는 그대로. */
export function effectOf(p: Proposal): { text: string; color: string } {
  const e = remainderEffect(p.preview.months)
  return e
    ? {
        text: t('pending.effLeft', { month: monthLabel(e.month), amount: signed(e.d) }),
        color: deltaInk(e.d),
      }
    : { text: t('pending.effNone'), color: 'var(--ink-3)' }
}

/** The remainder target's name of a month and how much it moves: "투자 −₩60,000". */
export function net(mo: MonthPreview): { text: string; color: string } | null {
  const r = mo.distribution.find((x) => x.kind === 'remainder')
  if (!r) return null
  const d = (r.amountKrw.after ?? 0) - (r.amountKrw.before ?? 0)
  if (d === 0) return null
  return { text: t('pending.monthNet', { name: r.name, amount: signed(d) }), color: deltaInk(d) }
}
