// The words of an AI proposal's card in 대기 중인 변경 (spec 022 R-4).
import { areaText, pairOf } from '../../components/pending/proposal-words'
import { t } from '../../i18n'
import { proposals, shown, summary, when, type Proposal } from '../../lib/proposals'

const STATE_TONE = { acc: 'brand', ok: 'in', mute: 'none' } as const
export const stateTone = (p: Proposal) =>
  p.status === 'stale' ? 'warn' : (STATE_TONE[shown(p).cls as keyof typeof STATE_TONE] ?? 'none')
export const chipOf = (p: Proposal) => ({
  label: p.keyName,
  icon: p.source === 'oauth' ? ('link' as const) : ('key' as const),
  tone: 'brand' as const,
})
export const metaOf = (p: Proposal) =>
  [
    t(p.source === 'oauth' ? 'pending.srcApp' : 'pending.srcKey'),
    areaText(p.preview.rows),
    when(p.createdAt),
  ]
    .filter(Boolean)
    .join(' · ')
/** Under the title: what it changes in words when the title is the AI's note, and how much changes when there is no one pair. */
export const subOf = (p: Proposal) =>
  [p.note?.trim() ? summary(p) : '', pairOf(p.preview.rows).count ?? '']
    .filter(Boolean)
    .join(' · ') || undefined
/** A note for a handled card, by how it ended. */
export function handledNote(p: Proposal): string {
  if (proposals.decided[p.id] === 'reverted') return t('pending.noteReverted')
  if (p.status === 'applied')
    return t('pending.noteApplied', { at: when(p.decidedAt ?? p.createdAt) })
  if (p.status === 'rejected')
    return t('pending.noteRejected', { at: when(p.decidedAt ?? p.createdAt) })
  if (p.status === 'expired') return t('pending.noteExpired', { at: when(p.expiresAt) })
  return t('pending.status.stale')
}
