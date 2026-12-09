import { DEFAULT_TIMEZONE, isTimeZone } from '@allot/core/calc'
import { computed, type Ref } from 'vue'

import { lang, t } from '../../i18n'
import { AMOUNT_FIELDS, areasOf, changePair } from '../../lib/change-view'
import { fmtDate } from '../../lib/display'
import { weekdayShort } from '../../lib/format'
import { dayIn } from '../../lib/history-period'
import { fieldName, incomeOf, tableName, worded } from '../../lib/proposals'
import { store, subName } from '../../lib/store'
import { HIDDEN, OP, WAS, type Change, type ChangeSet } from './types'

/** A stored value as text; an object (a plan change's 바뀌는 값) as "이름 값 · 이름 값" in words, never as JSON. */
const show = (v: unknown, table?: string): string =>
  v === null || v === undefined || v === ''
    ? '—'
    : Array.isArray(v)
      ? v.map((x) => show(x, table)).join(', ')
      : typeof v === 'object'
        ? Object.entries(v as Record<string, unknown>)
            .map(
              ([k, x]) =>
                `${fieldName(k, table)} ${worded(k, x, v as Record<string, unknown>, table)}`,
            )
            .join(' · ')
        : String(v)
const locale = () => (lang.value === 'en' ? 'en-US' : 'ko-KR')
const zone = () => {
  const tz = store.preferences.timezone
  return tz && isTimeZone(tz) ? tz : DEFAULT_TIMEZONE
}
export const timeOf = (at: string) =>
  new Date(at).toLocaleTimeString(locale(), { timeStyle: 'short', timeZone: zone() })
/** The day `YYYY-MM-DD` in the user's zone as a local midnight Date, for the date and weekday words. */
const dayDate = (at: string) => {
  const [y, m, d] = dayIn(new Date(at), store.preferences.timezone).split('-').map(Number)
  return new Date(y!, m! - 1, d!)
}
export const dayOf = (at: string) => {
  const d = dayDate(at)
  return `${fmtDate(d)} (${weekdayShort(d)})`
}
/** Fields that differ (update), or every visible field (insert / delete). */
export const fields = (c: Change) => {
  const keys = new Set(
    [...Object.keys(c.before ?? {}), ...Object.keys(c.after ?? {})].filter((k) => !HIDDEN.has(k)),
  )
  return [...keys]
    .map((k) => ({ k, b: c.before?.[k], a: c.after?.[k] }))
    .filter((f) => c.op !== 'update' || JSON.stringify(f.b) !== JSON.stringify(f.a))
}
export const isAi = (s: ChangeSet) => s.actorKind === 'api_key' || s.actorKind === 'oauth_app'
export const actorOf = (s: ChangeSet) =>
  isAi(s)
    ? s.actorLabel
      ? t('history.byKey', { key: s.actorLabel })
      : t('history.aiOnly')
    : s.actorKind === 'system'
      ? t('currency.system')
      : t('history.you')
/** The area under 무엇: the first area the set touches, "지출 외 1곳" when it touches several. */
export const areaOf = (s: ChangeSet) => {
  const a = areasOf(s.changes.map((c) => c.tableName))
  if (!a.length) return ''
  const first = t(`history.area.${a[0]!}`)
  return a.length > 1 ? t('pending.areaMany', { area: first, n: a.length - 1 }) : first
}
const targetName = (id: string) => store.targets.find((x) => x.id === id)?.name ?? id
const phaseName = (id: string) => {
  const p = store.phases.find((x) => x.id === id)
  return p ? `${p.label} ${p.name}` : id
}
const opWord = (c: Change) => `${tableName(c.tableName)} ${t(`history.op.${OP[c.op]}`)}`
const head = computed(
  () => [t('history.colField'), t('history.colBefore'), t('history.colAfter')] as const,
)

/** The words of a change-set list: names, labels, values and one row's lines, for the sets loaded so far. */
export function useHistoryText(sets: Ref<ChangeSet[]>) {
  /** A row's name in the loaded history (a deleted subscription, income, card or account), else null. */
  const nameIn = (table: string, id: string) => {
    for (const set of sets.value)
      for (const ch of set.changes) {
        const r = ch.tableName === table && ch.rowKey.id === id ? (ch.after ?? ch.before) : null
        if (typeof r?.name === 'string') return r.name
      }
    return null
  }
  /** A subscription's name, also when it has been deleted since (taken from the loaded history). */
  const subLabel = (id: string) =>
    store.subscriptions.some((x) => x.id === id)
      ? subName(id)
      : (nameIn('subscription', id) ?? t('history.deletedSub'))
  /** The income a money-received row is for: a deleted one by its name in the loaded history (review 4 F-1). */
  const incomeLabel = (id: unknown) =>
    typeof id === 'string' && !store.incomes.some((x) => x.id === id)
      ? (nameIn('income_item', id) ?? incomeOf(id))
      : incomeOf(id)
  const label = (c: Change) => {
    const r = c.after ?? c.before ?? {}
    if (c.tableName === 'plan_change' && typeof r.subId === 'string') return subLabel(r.subId)
    if (c.tableName === 'phase_amount')
      return `${phaseName(String(r.phaseId))} · ${targetName(String(r.targetId))}`
    // a month adjustment: its target and month (spec 013 S-14, review rc2-1 F-3)
    if (c.tableName === 'month_adjust') return `${targetName(String(r.targetId))} · ${String(r.ym)}`
    // money received (spec 014 S-3): the income it is for and its month (review 3 F-1)
    if (c.tableName === 'income_receipt') return `${incomeLabel(r.itemId)} · ${String(r.ym)}`
    const name = r.name ?? r.text ?? r.title ?? r.label ?? r.note
    return typeof name === 'string' && name ? name : Object.values(c.rowKey).join(' · ')
  }
  // Single-row tables (settings, preferences) have no name: no trailing separator (spec 007 V-9 b).
  const title = (c: Change) => {
    const l = label(c)
    return `${opWord(c)}${l ? ` · ${l}` : ''}`
  }
  /** The row's two parts: what was done, and to what. A revert names the change it undoes. */
  const parts = (s: ChangeSet) => {
    const first = s.changes[0]
    if (!first) return { op: t('history.noChange'), target: '' }
    const op = s.revertOf
      ? t('history.revertOp', {
          op: `${tableName(first.tableName)} ${t(`history.op.${WAS[first.op]}`)}`,
        })
      : opWord(first)
    const l = label(first)
    return {
      op,
      target: s.changes.length > 1 ? t('history.andMore', { head: l, n: s.changes.length - 1 }) : l,
    }
  }
  const summary = (s: ChangeSet) => {
    const p = parts(s)
    return p.target ? `${p.op} · ${p.target}` : p.op
  }
  /** A card's or an account's name, also when it has been deleted since (taken from the loaded history); else its id. */
  const linkName = (table: 'card' | 'bank_account', id: string) =>
    (table === 'card' ? store.cards : store.accounts).find((x) => x.id === id)?.name ??
    nameIn(table, id) ??
    id
  /**
   * A field's value: an allocation target by its name (a month adjustment's or a phase amount's target; review rc2-1 F-3),
   * a card or an account by its name (spec 018 S-8), else as stored.
   */
  const valueOf = (k: string, v: unknown, table?: string) =>
    table === 'income_receipt' && k === 'itemId'
      ? incomeLabel(v) // the income's name; null = the salary (review 3 F-1)
      : k === 'targetId' && typeof v === 'string'
        ? targetName(v)
        : k === 'amountMode' && (v === 'amount' || v === 'outgo' || v === 'remainder')
          ? t(`flow.mode.${v}`)
          : (k === 'sendsCardBills' || k === 'sendsTransfers') && typeof v === 'boolean'
            ? t(v ? 'flow.along.yes' : 'flow.along.no')
            : (k === 'cardId' || k === 'monthBasisCardId') && typeof v === 'string' && v
              ? linkName('card', v)
              : (k === 'accountId' || k === 'fromAccountId' || k === 'toAccountId') &&
                  typeof v === 'string' &&
                  v
                ? linkName('bank_account', v)
                : show(v, table)
  /** A money field reads with its sign (the line's from → to); other fields as the detail shows them. */
  const lineValue = (k: string, v: unknown, row: Record<string, unknown> | null, table: string) =>
    (AMOUNT_FIELDS as readonly string[]).includes(k) && typeof v === 'number'
      ? worded(k, v, row, table)
      : valueOf(k, v, table)
  /** 바뀐 것: the one before → after, or how much changed. */
  const lineOf = (s: ChangeSet): { diff?: { from: string; to: string }; text?: string } => {
    const p = changePair(s.changes, HIDDEN)
    const c = s.changes[0]
    if (!p || !c) return {}
    if (p.kind === 'pair')
      return {
        diff: {
          from: lineValue(p.field, p.b, c.before, c.tableName),
          to: lineValue(p.field, p.a, c.after, c.tableName),
        },
      }
    if (p.kind === 'insert')
      return {
        diff: {
          from: t('history.none'),
          to: p.field ? lineValue(p.field, p.a, c.after, c.tableName) : t('history.added'),
        },
      }
    if (p.kind === 'delete')
      return {
        diff: {
          from: p.field ? lineValue(p.field, p.b, c.before, c.tableName) : t('history.none'),
          to: t('history.removed'),
        },
      }
    return { text: t(p.kind === 'fields' ? 'history.fieldsN' : 'history.rowsN', { n: p.n }) }
  }
  const detailRows = (c: Change) =>
    fields(c).map((f) => ({
      k: f.k,
      label: fieldName(f.k, c.tableName),
      b: c.op === 'insert' ? '—' : valueOf(f.k, f.b, c.tableName),
      a: c.op === 'delete' ? '—' : valueOf(f.k, f.a, c.tableName),
    }))
  /** What reverting a set does, for the confirm dialog. */
  const effect = (s: ChangeSet) => {
    if (s.revertOf) return t('history.effectRevert')
    if (s.changes.length > 1) return t('history.effectMany', { n: s.changes.length })
    const c = s.changes[0]
    const target = c ? label(c) || tableName(c.tableName) : ''
    return t(
      c?.op === 'insert'
        ? 'history.effectInsert'
        : c?.op === 'delete'
          ? 'history.effectDelete'
          : 'history.effectUpdate',
      { target },
    )
  }
  /** The words a set is searched by: what and to what, who, its area, and every value before and after. */
  const words = (s: ChangeSet) => [
    summary(s),
    actorOf(s),
    areaOf(s),
    ...s.changes.flatMap((c) =>
      fields(c).flatMap((f) => [
        valueOf(f.k, f.b, c.tableName),
        valueOf(f.k, f.a, c.tableName),
        lineValue(f.k, f.b, c.before, c.tableName),
        lineValue(f.k, f.a, c.after, c.tableName),
      ]),
    ),
  ]
  return { head, title, parts, summary, valueOf, lineOf, detailRows, effect, words }
}
export type HistoryText = ReturnType<typeof useHistoryText>
