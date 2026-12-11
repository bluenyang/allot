import type { PlanChange, Spending, Subscription } from '@allot/core/data/types'
import { computed, onActivated, onDeactivated, ref, watch, type Ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { t } from '../../../i18n'
import { store } from '../../../lib/store'
import type { Kind } from './kinds'

/** The three editors of the page (spending, subscription, plan change), their add button and the `?add` address. */
export function useSpendEditors(kind: Ref<Kind>) {
  const route = useRoute()
  const router = useRouter()
  const spendEd = ref<{ item: Spending | null; start: 'general' | 'inst' } | null>(null)
  const subEd = ref<{ item: Subscription | null } | null>(null)
  const chEd = ref<{ item: PlanChange | null } | null>(null)
  function add() {
    if (kind.value === 'subs') subEd.value = { item: null }
    else spendEd.value = { item: null, start: kind.value }
  }
  const addLabel = computed(
    () =>
      ({
        general: t('spending.addGeneral'),
        inst: t('spending.addInst'),
        subs: t('subscriptions.addSub'),
      })[kind.value],
  )
  function editChange(c: PlanChange | null) {
    subEd.value = null
    chEd.value = { item: c }
  }
  // spec 011 A-13: an editor belongs to its tab; going to another tab (a tab, a link, an old #spend/… address) closes it.
  // Declared before the `?add` watcher below, so an add address that also changes the tab opens its editor after this.
  watch(kind, () => {
    spendEd.value = null
    subEd.value = null
    chEd.value = null
  })
  // and leaving the page (a menu entry, browser Back) closes it too: coming back does not find it open (spec 010 A-9)
  onDeactivated(() => {
    spendEd.value = null
    subEd.value = null
    chEd.value = null
  })

  // "/spend/<tab>?add" (Home's 기록 추가; the old #subs?add): the tab's add editor; only `add` is taken out of the address.
  // The key is `add` followed by nothing that is a word character (review 1 F-4).
  const ADD = /^add(?!\w)/
  function checkAdd() {
    if (route.meta.page !== 'spend') return // kept alive: other pages' addresses are not ours
    const key = Object.keys(route.query).find((k) => ADD.test(k))
    if (key === undefined) return
    const { [key]: _add, ...rest } = route.query
    void router.replace({ path: route.path, query: rest })
    const tab = String(route.params.tab)
    if (tab === 'general' || tab === 'inst') spendEd.value = { item: null, start: tab }
    else subEd.value = { item: null }
  }
  onActivated(checkAdd)
  watch(() => route.query, checkAdd, { immediate: true })
  // "/spend/<tab>?edit=<id>" (spec 027 R-4: 흐름's 카드 고르기 for a spending paid by card with no card): that spending's
  // editor; only `edit` is taken out of the address
  function checkEdit() {
    if (route.meta.page !== 'spend') return
    const id = route.query.edit
    if (typeof id !== 'string') return
    const { edit: _edit, ...rest } = route.query
    void router.replace({ path: route.path, query: rest })
    const sp = store.spendings.find((s) => s.id === id)
    if (sp) spendEd.value = { item: sp, start: sp.how === 'lump' ? 'general' : 'inst' }
  }
  onActivated(checkEdit)
  watch(() => route.query, checkEdit, { immediate: true })

  return { spendEd, subEd, chEd, add, addLabel, editChange }
}
