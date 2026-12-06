import { t } from '../../i18n'
import { monthShort } from '../../lib/format'
import {
  changed,
  fieldName,
  money,
  rowFields,
  rowLabel,
  rowTitle,
  summary,
  tableName,
  when,
  worded,
  type Proposal,
} from '../../lib/proposals'

/** The rows a proposal lists: each changed field, each added or removed row, and what it does to this month's transfer and remainder. */
export function diffRows(p: Proposal) {
  const out: { k: string; from: string; to: string }[] = []
  for (const c of p.preview.rows) {
    if (c.op === 'update') {
      for (const f of rowFields(c))
        out.push({
          k: `${tableName(c.table)} · ${rowLabel(c) || fieldName(f.k, c.table)}${rowLabel(c) ? ` · ${fieldName(f.k, c.table)}` : ''}`,
          from: worded(f.k, f.b, c.before, c.table),
          to: worded(f.k, f.a, c.after, c.table),
        })
    } else out.push({ k: rowTitle(c), from: '', to: '' })
  }
  const m = p.preview.months[0]
  if (m) {
    const mon = monthShort(Number(m.month.slice(5)))
    if (changed(m.transferKrw))
      out.push({
        k: t('dashboard.propTransfer', { month: mon }),
        from: money(m.transferKrw.before),
        to: money(m.transferKrw.after),
      })
    const r = m.distribution.find((x) => x.kind === 'remainder')
    if (r && changed(r.amountKrw))
      out.push({
        k: t('dashboard.propRemainder', { month: mon, name: r.name }),
        from: money(r.amountKrw.before),
        to: money(r.amountKrw.after),
      })
  }
  return out
}
export const cardMeta = (p: Proposal) =>
  t('pending.meta', { key: p.keyName, at: when(p.createdAt), summary: summary(p) })
