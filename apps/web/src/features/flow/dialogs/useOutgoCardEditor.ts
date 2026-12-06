import type { OutgoCard, OutgoItemType } from '@allot/core/data/types'
import { computed, ref, watch } from 'vue'

import type { IconName } from '../../../components/ui/icons'
import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { OUTGO_ICON, accName } from '../../../lib/flow-look'
import { knownIcon } from '../../../lib/icon-pick'
import { store } from '../../../lib/store'
import { useEditor } from '../../../lib/useEditor'

// State of OutgoCardEditor (spec 019 S-35, W-20): the editor, the kind, the icon and the items that can be ticked.
export function useOutgoCardEditor(
  props: { initial: OutgoCard | null; source?: { accountId?: string; income?: string } },
  emit: (e: 'close') => void,
) {
  const blank = (): OutgoCard => ({
    id: '',
    kind: 'regular',
    name: '',
    icon: null,
    items: [],
    sourceAccountId: props.source?.accountId ?? null,
    sourceIncome: props.source?.accountId ? null : (props.source?.income ?? 'salary'),
    depositAccountId: null,
  })
  const check = (x: OutgoCard) =>
    !x.name.trim()
      ? t('flow.ocEd.needName')
      : x.kind === 'deposit' && !x.depositAccountId
        ? t('flow.ocEd.needAccount')
        : null
  const ed = useEditor('outgoCards', blank, check)
  const edit = ed.item
  ed.open(props.initial ?? undefined)
  watch(edit, (v) => {
    if (!v) emit('close')
  })
  const isNew = !props.initial
  const title = props.initial ? t('flow.ocEd.edit') : t('flow.ocEd.add')

  type Kind = OutgoCard['kind']
  const KINDS = computed(() =>
    (['regular', 'general', 'deposit'] as const).map((id) => ({
      id,
      label: t(`flow.oc.kind.${id}`),
    })),
  )
  const kind = computed({
    get: (): Kind => edit.value!.kind,
    set: (v: Kind) => {
      edit.value!.kind = v
    },
  })
  // null = the kind's icon; a stored name the picker does not know is kept until another is picked (S-22)
  const fallback = computed((): IconName => OUTGO_ICON[edit.value?.kind ?? 'regular'])
  const iconDef = computed(() => !knownIcon(edit.value?.icon))
  const icon = computed({
    get: (): IconName => knownIcon(edit.value?.icon) ?? fallback.value,
    set: (v: IconName) => {
      edit.value!.icon = v
    },
  })
  /** where the card hangs (shown): the account, or the income ('salary' = 월급) */
  const sourceText = computed(() => {
    const x = edit.value
    if (!x) return ''
    if (x.sourceAccountId) return accName(x.sourceAccountId)
    if (!x.sourceIncome || x.sourceIncome === 'salary') return t('flow.salary')
    return store.incomes.find((i) => i.id === x.sourceIncome)?.name ?? '—'
  })
  /** the account the card leaves (its source; an income card's is the account the salary comes into) */
  const sourceAccount = computed(
    () => edit.value?.sourceAccountId ?? store.settings.payAccountId ?? null,
  )
  const cardAccount = (cardId: string | null | undefined) =>
    cardId ? (store.cards.find((c) => c.id === cardId)?.accountId ?? null) : null
  interface Row {
    id: string
    label: string
    sub: string
    why: string
  }
  const GROUPS: Record<'regular' | 'general', OutgoItemType[]> = {
    regular: ['subscription', 'living'],
    general: ['spending', 'card'],
  }
  /** the rows of one item type, each with why it cannot be ticked ('' = it can) */
  function rowsOf(type: OutgoItemType): Row[] {
    const x = edit.value
    const holder = (id: string) =>
      store.outgoCards.find(
        (c) =>
          c.id !== x?.id &&
          c.kind !== 'deposit' &&
          c.items.some((i) => i.type === type && i.id === id),
      )
    const why = (id: string, own: string | null) => {
      const h = holder(id)
      if (h) return t('flow.ocEd.taken', { card: h.name })
      if (own && own !== sourceAccount.value)
        return t('flow.ocEd.account', { account: accName(own) })
      return ''
    }
    if (type === 'subscription')
      return store.subscriptions.map((s) => {
        const own = s.cardId ? cardAccount(s.cardId) : (s.accountId ?? null)
        return {
          id: s.id,
          label: s.name,
          sub: s.cardId
            ? (store.cards.find((c) => c.id === s.cardId)?.name ?? '')
            : s.accountId
              ? accName(s.accountId)
              : '',
          why: why(s.id, own),
        }
      })
    if (type === 'living')
      return store.livingItems.map((l) => ({
        id: l.id,
        label: l.name,
        sub: fmtMoney(l.amount),
        why: why(l.id, null),
      }))
    // a cancelled spending is shown while the card holds it (so it is never sent unseen, rc2-15c)
    if (type === 'spending')
      return store.spendings
        .filter((s) => !s.cancelled || x?.items.some((i) => i.type === type && i.id === s.id))
        .map((s) => {
          const own = s.payBy === 'card' ? cardAccount(s.cardId) : null
          return { id: s.id, label: s.name, sub: fmtMoney(s.amount), why: why(s.id, own) }
        })
    return store.cards.map((c) => ({
      id: c.id,
      label: c.name,
      sub: c.accountId ? accName(c.accountId) : '',
      why: why(c.id, c.accountId ?? null),
    }))
  }
  const groups = computed(() =>
    edit.value && edit.value.kind !== 'deposit'
      ? GROUPS[edit.value.kind].map((type) => ({ type, rows: rowsOf(type) }))
      : [],
  )
  /** the ticked ids of one item type (the check list's model); a change keeps the other types' items as they are */
  function ticked(type: OutgoItemType) {
    return computed({
      get: () => (edit.value?.items ?? []).filter((i) => i.type === type).map((i) => i.id),
      set: (ids: readonly string[]) => {
        const x = edit.value!
        const had = new Set(x.items.filter((i) => i.type === type).map((i) => i.id))
        // the order of the items as stored: those kept stay where they were, new ones go at the end
        x.items = [
          ...x.items.filter((i) => i.type !== type || ids.includes(i.id)),
          ...ids.filter((id) => !had.has(id)).map((id) => ({ type, id })),
        ]
      },
    })
  }
  const TICKED = {
    subscription: ticked('subscription'),
    living: ticked('living'),
    spending: ticked('spending'),
    card: ticked('card'),
  }
  /**
   * rc2-15c (review rc2-r10 F-3): the dialog sends only the items it shows — those of the kind's item types that still exist
   * (an item deleted since, or one of the other kind's types after the kind changed, is not sent); a deposit card has none.
   */
  function save() {
    const x = edit.value
    if (x) {
      const shown = new Set(groups.value.flatMap((g) => g.rows.map((r) => `${g.type}:${r.id}`)))
      x.items = x.items.filter((i) => shown.has(`${i.type}:${i.id}`))
    }
    return ed.save()
  }
  const depositOpts = computed(() => [
    ['', t('flow.ocEd.pick')] as const,
    ...store.accounts.map((a) => [a.id, a.name] as const),
  ])
  const deposit = computed({
    get: () => edit.value?.depositAccountId ?? '',
    set: (v: string) => {
      edit.value!.depositAccountId = v || null
    },
  })

  // ---------- delete ----------
  const askDel = ref(false)
  async function confirmDelete() {
    askDel.value = false
    await ed.remove()
  }
  return {
    ed,
    edit,
    isNew,
    title,
    KINDS,
    kind,
    iconDef,
    icon,
    sourceText,
    groups,
    TICKED,
    save,
    depositOpts,
    deposit,
    askDel,
    confirmDelete,
  }
}
