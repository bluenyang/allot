<script setup lang="ts">
import type { OutgoCard, OutgoItemType } from '@allot/core/data/types'
// 지출 카드 추가·수정 (spec 019 S-35, W-20; 0.1.10 rebuild in the kit's large dialog): a bundle of what goes out, attached to
// the card it was opened from — an account card, the pay card or an income card (its source, shown, not changed here).
// Kind 정기지출 (subscriptions, living items) or 일반지출 (spendings, credit cards): the items as check boxes (CheckList) —
// one already in another outgo card cannot be ticked and says which card holds it, one paid from another account cannot
// be ticked and says which (the user's two rules; the API refuses them too). 예적금: one account, the card shows what goes
// into it. Name* and icon (none = the kind's). useEditor; the API's message is shown. Delete asks first.
import { computed, ref, watch } from 'vue'

import { t } from '../../i18n'
import { fmtMoney } from '../../lib/display'
import { OUTGO_ICON, accName } from '../../lib/flow-look'
import { knownIcon } from '../../lib/icon-pick'
import { store } from '../../lib/store'
import { useEditor } from '../../lib/useEditor'
import Button from '../ui/Button.vue'
import CheckList from '../ui/CheckList.vue'
import DangerBox from '../ui/DangerBox.vue'
import Dialog from '../ui/Dialog.vue'
import Dropdown from '../ui/Dropdown.vue'
import Field from '../ui/Field.vue'
import HelpButton from '../ui/HelpButton.vue'
import IconPicker from '../ui/IconPicker.vue'
import type { IconName } from '../ui/icons'
import Note from '../ui/Note.vue'
import ReadValue from '../ui/ReadValue.vue'
import Seg from '../ui/Seg.vue'
import TextInput from '../ui/TextInput.vue'

const props = defineProps<{
  initial: OutgoCard | null
  source?: { accountId?: string; income?: string }
}>()
const emit = defineEmits<{ close: [] }>()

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
    if (own && own !== sourceAccount.value) return t('flow.ocEd.account', { account: accName(own) })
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
</script>

<template>
  <Dialog
    v-if="edit"
    :title="title"
    :hint="t('flow.ocEd.desc')"
    :width="680"
    data-testid="outgo-editor"
    @close="ed.close"
  >
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('flow.ocEd.name')"
      req
      ><TextInput
        :id="id"
        v-model="edit.name"
        autocomplete="off"
        :maxlength="60"
        data-testid="oc-name"
    /></Field>
    <Field
      class="gap-2!"
      :label="t('kit.icon')"
      as-button
    >
      <IconPicker
        v-model="icon"
        :def="iconDef"
        can-def
        :note="t('fa.oc.iconNote')"
        @def="edit.icon = null"
      />
    </Field>
    <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
      <div
        data-testid="field"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="oc-kind-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('flow.ocEd.kind') }}</span
        >
        <Seg
          class="flex! w-full!"
          v-model="kind"
          :items="KINDS"
          labelledby="oc-kind-l"
          data-testid="outgo-kind"
        />
      </div>
      <Field
        class="gap-2!"
        :label="t('flow.ocEd.source')"
        as-button
      >
        <ReadValue data-testid="outgo-source">{{ sourceText }}</ReadValue>
      </Field>
    </div>
    <Field
      class="gap-2!"
      v-if="edit.kind === 'deposit'"
      v-slot="{ id, lid }"
      :label="t('flow.ocEd.deposit')"
      req
      :hint="t('flow.ocEd.depositHint')"
      as-button
    >
      <Dropdown
        :id="id"
        v-model="deposit"
        :options="depositOpts"
        :title="t('flow.ocEd.deposit')"
        full
        :labelledby="lid"
        data-testid="oc-dep"
      />
    </Field>
    <div
      data-testid="field"
      v-else
      class="fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('flow.ocEd.items') }}<HelpButton :text="t('flow.ocEd.itemsHint')"
      /></span>
      <div
        data-testid="field"
        v-for="g in groups"
        :key="g.type"
        class="fld mt-1.5 flex min-w-0 flex-col gap-2"
        :data-group="g.type"
      >
        <span
          data-testid="field-label"
          :id="`oc-g-${g.type}`"
          class="m-0 m-0! block text-13 font-semibold text-ink-3! text-label"
          >{{ t(`flow.ocEd.group.${g.type}`) }}</span
        >
        <span
          v-if="!g.rows.length"
          class="m-0 text-13 leading-[1.45] text-ink-3"
          >{{ t('flow.ocEd.noItems') }}</span
        >
        <CheckList
          v-else
          v-model="TICKED[g.type].value"
          :items="g.rows"
          :labelledby="`oc-g-${g.type}`"
          data-testid="outgo-items"
        />
      </div>
    </div>
    <DangerBox
      v-if="!isNew"
      :title="t('fa.oc.deleteHead')"
      :text="t('fa.oc.deleteText')"
    >
      <Button
        sm
        kind="bad"
        icon="trash"
        @click="askDel = true"
        >{{ t('common.delete') }}</Button
      >
    </DangerBox>
    <Note
      v-if="ed.error.value"
      warn
      role="alert"
      >{{ ed.error.value }}</Note
    >
    <template #foot>
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="ed.close"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="pri"
        :disabled="ed.busy.value"
        @click="save"
        >{{ t('common.save') }}</Button
      >
    </template>
  </Dialog>

  <Dialog
    v-if="askDel && edit && props.initial"
    :title="t('common.deleteAsk', { name: props.initial.name })"
    :width="480"
    @close="askDel = false"
  >
    <Note>{{ t('common.deleteAskNote') }}</Note>
    <template #foot>
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="askDel = false"
        >{{ t('fa.keep') }}</Button
      >
      <Button
        sm
        kind="danger"
        :disabled="ed.busy.value"
        @click="confirmDelete"
        >{{ t('common.delete') }}</Button
      >
    </template>
  </Dialog>
</template>
