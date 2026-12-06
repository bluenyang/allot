// How the admin screen words and shapes the accounts list (no calls).
import { lang, t } from '../../i18n'
import type { User } from './admin'

export const STATUS = (u: User) =>
  u.banned
    ? t('admin.statusBanned')
    : u.status === 'pending'
      ? t('admin.statusPending')
      : t('admin.statusActive')
export const statusTone = (u: User) =>
  u.banned ? ('none' as const) : u.status === 'pending' ? ('warn' as const) : ('in' as const)
export function usersSummary(n: readonly User[]) {
  const banned = n.filter((u) => u.banned).length
  const waiting = n.filter((u) => u.status === 'pending' && !u.banned).length
  return (
    t('admin.summary', { n: n.length, active: n.length - banned - waiting, waiting }) +
    (banned ? ` · ${t('admin.summaryBanned', { n: banned })}` : '')
  )
}
export const fmtDate = (at: string) =>
  new Date(at).toLocaleDateString(lang.value === 'en' ? 'en-US' : 'ko-KR', {
    dateStyle: 'medium',
  })
