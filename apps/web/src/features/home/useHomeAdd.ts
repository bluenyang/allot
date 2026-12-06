import { ymOf } from '@allot/core/calc'
import type { EventKind } from '@allot/core/data/types'
import { computed, ref, watch } from 'vue'

import { t } from '../../i18n'
import { DEFAULT_EVENT_KIND, EVENT_KINDS, eventKindLabel } from '../../lib/labels'
import { saveItem } from '../../lib/store'
import { showToast } from '../../lib/toast'
import type { HomeBase } from './useHomeBase'

export type AddKind = 'todo' | 'event' | 'sub' | 'oneoff'

/** 기록 추가 (spec 010 S-6): what to record first, then its fields. */
export function useHomeAdd(base: HomeBase) {
  const { now, router } = base
  const adding = ref(false)
  const addKind = ref<AddKind>('todo')
  const addText = ref('')
  const evTitle = ref('')
  // an event's month is a calendar month (spec 018 S-3): today's, whatever the month basis names today's period
  const evWhen = ref(ymOf(now))
  const evKind = ref<EventKind>(DEFAULT_EVENT_KIND)
  const addError = ref('')
  const addBusy = ref(false)
  const ADD_KINDS = computed(() => [
    { id: 'todo' as const, label: t('addRecord.todo'), desc: t('addRecord.todoHint') },
    { id: 'event' as const, label: t('addRecord.event'), desc: t('addRecord.eventHint') },
    { id: 'sub' as const, label: t('addRecord.sub'), desc: t('addRecord.subHint') },
    { id: 'oneoff' as const, label: t('addRecord.oneoff'), desc: t('addRecord.oneoffHint') },
  ])
  const evKinds = computed(() => EVENT_KINDS.map((k) => [k, eventKindLabel(k)] as const))
  function openAdd(k: AddKind) {
    addKind.value = k
    addText.value = ''
    evTitle.value = ''
    evWhen.value = ymOf(now)
    evKind.value = DEFAULT_EVENT_KIND
    addError.value = ''
    adding.value = true
  }
  watch(addKind, () => {
    addError.value = ''
  })
  async function saveAdd() {
    addError.value = ''
    if (addKind.value === 'sub' || addKind.value === 'oneoff') {
      adding.value = false
      // the spending page opens its add editors (spec 012 S-3)
      void router.push(addKind.value === 'sub' ? '/spend/subs?add' : '/spend/general?add')
      return
    }
    if (addKind.value === 'todo' && !addText.value.trim())
      return void (addError.value = t('dashboard.needDetails'))
    if (addKind.value === 'event') {
      if (!evTitle.value.trim()) return void (addError.value = t('timeline.needDetails'))
      if (!/^\d{4}-\d{2}(~\d{2})?$/.test(evWhen.value))
        return void (addError.value = t('timeline.needWhen'))
    }
    addBusy.value = true
    try {
      if (addKind.value === 'todo')
        await saveItem('checks', { id: '', text: addText.value, done: false })
      else
        await saveItem('events', {
          id: '',
          when: evWhen.value,
          kind: evKind.value,
          title: evTitle.value,
          state: 'todo',
        })
      showToast(t('addRecord.saved'))
      adding.value = false
    } catch (e) {
      addError.value = (e as Error).message
    } finally {
      addBusy.value = false
    }
  }
  return {
    adding,
    addKind,
    addText,
    evTitle,
    evWhen,
    evKind,
    addError,
    addBusy,
    ADD_KINDS,
    evKinds,
    openAdd,
    saveAdd,
  }
}
