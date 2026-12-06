// The key dialog's state and its changes (each sent alone, PATCH /api/keys/:id; 폐기 DELETE), taking the server's
// answer; moved out of KeyManageDialog.vue (spec 024 R-4).
import { ref } from 'vue'

import { t } from '../../i18n'
import { ApiError } from '../../lib/api'
import { revokeKey, updateKey, type KeyChange, type KeyItem } from '../../lib/keys'
import { sessionScope } from '../../lib/store'
import { showToast } from '../../lib/toast'

export function useKeyManage(
  props: { item: KeyItem; capped: boolean },
  emit: { (e: 'close'): void; (e: 'changed'): void },
) {
  const k = ref<KeyItem>(props.item)
  const confirming = ref(false)
  const error = ref('')
  const busy = ref(false)
  const changing = ref<'name' | 'scope' | 'extend' | null>(null)
  const nameDraft = ref('')
  let gone = false

  function startChange(what: 'name' | 'scope' | 'extend') {
    error.value = ''
    changing.value = changing.value === what ? null : what
    nameDraft.value = k.value.name
  }
  async function change(body: KeyChange, done: string | ((x: KeyItem) => string)) {
    error.value = ''
    busy.value = true
    const s = sessionScope()
    try {
      const r = await updateKey(k.value.id, body)
      if (gone || !s.alive()) return
      k.value = r.item
      changing.value = null
      showToast(typeof done === 'string' ? done : done(r.item))
      emit('changed')
    } catch (e) {
      error.value = e instanceof ApiError ? e.message : t('security.updateFailed')
    } finally {
      busy.value = false
    }
  }
  function saveName() {
    const name = nameDraft.value.trim()
    if (!name) return (error.value = t('settingsAi.needName'))
    if (name.length > 32) return (error.value = t('settingsAi.nameMax'))
    return change({ name }, (x) => t('security.renamed', { name: x.name }))
  }
  const saveScope = (body: KeyChange) => change(body, t('security.scopeSaved'))
  const extend = (days: number | null) => change({ extendDays: days }, t('security.extended'))
  async function revoke() {
    error.value = ''
    busy.value = true
    try {
      await revokeKey(k.value.id)
      showToast(t('settingsAi.revoked', { name: k.value.name }))
      emit('changed')
      emit('close')
    } catch (e) {
      error.value = e instanceof ApiError ? e.message : t('settingsAi.revokeFailed')
    } finally {
      busy.value = false
    }
  }
  const countText = (n: number) =>
    t('settingsAi.proposalsN', { n: `${n}${props.capped ? '+' : ''}` })
  const close = () => {
    gone = true
    emit('close')
  }
  return {
    k,
    confirming,
    error,
    busy,
    changing,
    nameDraft,
    startChange,
    saveName,
    saveScope,
    extend,
    revoke,
    countText,
    close,
  }
}
