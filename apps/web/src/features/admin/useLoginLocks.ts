// The e-mails locked by too many failed logins, and 잠금 풀기 (spec 013 S-24, S-26, A-37).
import { ref, type Ref } from 'vue'

import { t } from '../../i18n'
import { ApiError, api } from '../../lib/api'
import type { Lock } from './admin'

export function useLoginLocks(
  active: boolean,
  error: Ref<string>,
  busy: Ref<boolean>,
  onUnlocked: (msg: string) => void,
) {
  const locks = ref<Lock[]>([])
  async function loadLocks() {
    locks.value = (await api<{ locks: Lock[] }>('GET', '/api/admin/login-locks')).locks
  }
  if (active)
    loadLocks().catch((err) => {
      error.value = err instanceof ApiError ? err.message : t('admin.loadFailed')
    })
  async function unlockEmail(l: Lock) {
    busy.value = true
    error.value = ''
    try {
      await api('DELETE', `/api/admin/login-locks/${encodeURIComponent(l.email)}`)
      await loadLocks()
      onUnlocked(t('security.unlocked', { email: l.email }))
    } catch (err) {
      error.value = err instanceof ApiError ? err.message : t('admin.saveFailed')
    } finally {
      busy.value = false
    }
  }
  return { locks, unlockEmail }
}
