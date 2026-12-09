import { ref } from 'vue'

import { t } from '../../i18n'
import { saveItem, type store } from '../../lib/store'
import { showToast } from '../../lib/toast'
import { useEditor } from '../../lib/useEditor'

/** 확인 항목: the editor of one check and the question before it is deleted. */
export function useHomeChecks() {
  const chkEd = useEditor(
    'checks',
    () => ({ id: '', text: '', done: false }),
    (c) => (!c.text.trim() ? t('dashboard.needDetails') : null),
  )
  const asking = ref(false)
  const toggle = (c: (typeof store.checks)[number]) => {
    saveItem('checks', { ...c, done: !c.done }).catch((e: Error) =>
      showToast(e.message, { error: true }),
    )
  }
  async function removeCheck() {
    asking.value = false
    await chkEd.remove()
  }
  return { chkEd, asking, toggle, removeCheck }
}
