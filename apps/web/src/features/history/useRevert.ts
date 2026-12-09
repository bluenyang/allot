import { ref, type Ref } from 'vue'

import { t } from '../../i18n'
import { ApiError, api } from '../../lib/api'
import { loadState } from '../../lib/store'
import { showToast } from '../../lib/toast'
import type { ChangeSet } from './types'

/** A set is reverted like a commit, after the confirm dialog: the opposite change is saved as a new set. */
export function useRevert(
  busy: Ref<boolean>,
  load: () => Promise<void>,
  summary: (s: ChangeSet) => string,
) {
  const ask = ref<ChangeSet | null>(null)
  const askError = ref('')
  function openAsk(s: ChangeSet) {
    ask.value = s
    askError.value = ''
  }
  async function revert() {
    const s = ask.value
    if (!s) return
    busy.value = true
    askError.value = ''
    try {
      await api('POST', `/api/changes/${s.id}/revert`)
      ask.value = null
      showToast(t('history.revertedToast', { summary: summary(s) }))
      await loadState() // the screens show what the server holds now
      await load()
    } catch (e) {
      askError.value = e instanceof ApiError ? e.message : t('history.revertFailed')
    } finally {
      busy.value = false
    }
  }
  return { ask, askError, openAsk, revert }
}
