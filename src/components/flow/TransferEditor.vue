<script setup lang="ts">
import type { AccountTransfer, DayShift } from '@allot/core/data/types'
// 정기 이체 추가·수정 (spec 019 S-8, S-9, S-24, W-7; 0.1.10 rebuild in the kit's large dialog): money moved every month
// from one of the user's accounts to another — name*, icon (none = the receiving account's), the account it leaves and
// the one it goes to, amount, day (1–31; a month without it uses its last day) and its own weekend and holiday rule,
// first month, stop month (empty = no end), memo. useEditor; the API decides what is valid (S-9) and its message is shown;
// the checks here only say what is missing before a request (as before). `fromId` / `toId` pick an account for a new one.
// A transfer whose money moves from a month before this one says so in the foot before saving (never refused).
import { computed, ref, watch } from 'vue'

import { t } from '../../i18n'
import { knownIcon, transferDefault } from '../../lib/icon-pick'
import { startsInPast, thisYm } from '../../lib/month'
import { store } from '../../lib/store'
import { useEditor } from '../../lib/useEditor'
import Button from '../ui/Button.vue'
import DangerBox from '../ui/DangerBox.vue'
import Dialog from '../ui/Dialog.vue'
import Dropdown from '../ui/Dropdown.vue'
import Field from '../ui/Field.vue'
import IconPicker from '../ui/IconPicker.vue'
import type { IconName } from '../ui/icons'
import MoneyInput from '../ui/MoneyInput.vue'
import MonthPicker from '../ui/MonthPicker.vue'
import Note from '../ui/Note.vue'
import Seg from '../ui/Seg.vue'
import TextArea from '../ui/TextArea.vue'
import TextInput from '../ui/TextInput.vue'

const props = defineProps<{ initial: AccountTransfer | null; fromId?: string; toId?: string }>()
const emit = defineEmits<{ close: [] }>()

const now = thisYm()
const blank = (): AccountTransfer => ({
  id: '',
  name: '',
  fromAccountId: props.fromId ?? '',
  toAccountId: props.toId ?? '',
  amount: null as unknown as number,
  day: store.settings.transferDay,
  fromYm: now,
  stopYm: null,
  shift: 'none',
  note: '',
})
const check = (x: AccountTransfer) =>
  !x.name.trim()
    ? t('transfers.needName')
    : !x.fromAccountId || !x.toAccountId
      ? t('transfers.needAccounts')
      : x.fromAccountId === x.toAccountId
        ? t('transfers.sameAccount')
        : typeof x.amount !== 'number' || !(x.amount >= 1)
          ? t('transfers.needAmount')
          : !x.fromYm
            ? t('transfers.needFrom')
            : x.stopYm && x.stopYm <= x.fromYm
              ? t('transfers.stopEarly')
              : null
const ed = useEditor('transfers', blank, check)
const edit = ed.item
ed.open(props.initial ?? undefined)
watch(edit, (v) => {
  if (!v) emit('close')
})
const isNew = !props.initial
const title = props.initial ? t('transfers.editTitle') : t('transfers.addTitle')

const accountOpts = computed(() => [
  ['', t('transfers.pick')] as const,
  ...store.accounts.map((a) => [a.id, a.name] as const),
])
const dayOpts = Array.from(
  { length: 31 },
  (_, i) => [String(i + 1), t('transfers.dayOf', { n: i + 1 })] as const,
)
const day = computed({
  get: () => String(edit.value!.day),
  set: (v: string) => {
    edit.value!.day = Number(v)
  },
})
const SHIFTS = computed(() =>
  (['before', 'none', 'after'] as const).map((id) => ({
    id,
    label: t(`settings.general.shiftShort.${id}`),
  })),
)
const shift = computed({
  get: (): DayShift => edit.value!.shift ?? 'none',
  set: (v: DayShift) => {
    edit.value!.shift = v
  },
})
const amount = computed({
  get: () => (typeof edit.value!.amount === 'number' ? edit.value!.amount : null),
  set: (v: number | null) => {
    edit.value!.amount = v as number
  },
})
// '' in the month field is "no end" (null)
const stop = computed({
  get: () => edit.value?.stopYm ?? '',
  set: (v: string) => {
    edit.value!.stopYm = v || null
  },
})
const fromYm = computed({
  get: () => edit.value?.fromYm ?? '',
  set: (v: string) => {
    edit.value!.fromYm = v
  },
})
const note = computed({
  get: () => edit.value?.note ?? '',
  set: (v: string) => {
    edit.value!.note = v
  },
})
// S-24: null = the default, the icon of the account it goes to; a stored name the picker does not know is kept (S-22)
const fallback = computed(() =>
  transferDefault(store.accounts.find((a) => a.id === edit.value?.toAccountId)),
)
const iconDef = computed(() => !knownIcon(edit.value?.icon))
const icon = computed({
  get: (): IconName => knownIcon(edit.value?.icon) ?? fallback.value,
  set: (v: IconName) => {
    edit.value!.icon = v
  },
})
/**
 * rc2-10 item 11: a transfer saved with a start month before this month changes the past months' numbers — said in the
 * foot before saving (never refused). For an edit, only when something that moves money changed.
 */
const MONEY_KEYS = [
  'fromAccountId',
  'toAccountId',
  'amount',
  'day',
  'fromYm',
  'stopYm',
  'shift',
] as const
const pastWarn = computed(() => {
  const x = edit.value
  if (!x || !startsInPast(x.fromYm)) return ''
  const o = props.initial
  const v = (r: AccountTransfer, k: (typeof MONEY_KEYS)[number]) =>
    k === 'shift' ? (r.shift ?? 'none') : (r[k] ?? null)
  return !o || MONEY_KEYS.some((k) => v(x, k) !== v(o, k)) ? t('flow.pastWarn') : ''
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
    :hint="t('transfers.desc')"
    :width="680"
    @close="ed.close"
  >
    <Note
      v-if="store.accounts.length < 2"
      data-testid="tr-no-accounts"
      >{{ t('transfers.noAccounts') }}</Note
    >
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('transfers.name')"
      req
      ><TextInput
        :id="id"
        v-model="edit.name"
        autocomplete="off"
        :maxlength="60"
        :placeholder="t('transfers.namePh')"
        data-testid="tr-name"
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
        :note="t('fa.xfer.iconNote')"
        @def="edit.icon = null"
      />
    </Field>
    <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
      <Field
        class="gap-2!"
        v-slot="{ id, lid }"
        :label="t('transfers.from')"
        req
        as-button
      >
        <Dropdown
          :id="id"
          v-model="edit.fromAccountId"
          :options="accountOpts"
          :title="t('transfers.from')"
          full
          :labelledby="lid"
          data-testid="tr-from"
        />
      </Field>
      <Field
        class="gap-2!"
        v-slot="{ id, lid }"
        :label="t('transfers.to')"
        req
        as-button
      >
        <Dropdown
          :id="id"
          v-model="edit.toAccountId"
          :options="accountOpts"
          :title="t('transfers.to')"
          full
          :labelledby="lid"
          data-testid="tr-to"
        />
      </Field>
    </div>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('transfers.amount')"
      req
      ><MoneyInput
        :id="id"
        v-model="amount"
        data-testid="tr-amount"
    /></Field>
    <div
      data-testid="field"
      class="fld flex min-w-0 flex-col gap-2"
    >
      <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
        <Field
          class="gap-2!"
          v-slot="{ id, lid }"
          :label="t('transfers.day')"
          as-button
        >
          <Dropdown
            :id="id"
            v-model="day"
            :options="dayOpts"
            :title="t('transfers.day')"
            full
            :labelledby="lid"
            data-testid="tr-day"
          />
        </Field>
        <div
          data-testid="field"
          class="fld flex min-w-0 flex-col gap-2"
        >
          <span
            data-testid="field-label"
            id="tr-shift-l"
            class="m-0 block text-13 font-semibold text-label"
            >{{ t('settings.general.shiftLabel') }}</span
          >
          <Seg
            class="flex! w-full!"
            v-model="shift"
            :items="SHIFTS"
            labelledby="tr-shift-l"
            data-testid="tr-shift"
          />
        </div>
      </div>
      <span class="m-0 text-13 leading-[1.45] text-ink-3">{{ t('transfers.dayHint') }}</span>
    </div>
    <div
      data-testid="field"
      class="fld flex min-w-0 flex-col gap-2"
    >
      <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
        <Field
          class="gap-2!"
          :label="t('transfers.fromYm')"
          req
          as-button
        >
          <MonthPicker
            v-model="fromYm"
            :now="now"
            field
            :group="t('transfers.fromYm')"
            data-testid="tr-fromym"
          />
        </Field>
        <Field
          class="gap-2!"
          :label="t('transfers.stopYm')"
          opt
          as-button
        >
          <MonthPicker
            v-model="stop"
            :now="now"
            field
            clearable
            :placeholder="t('fa.xfer.noStop')"
            :group="t('transfers.stopYm')"
            data-testid="tr-stopym"
          />
        </Field>
      </div>
      <span class="m-0 text-13 leading-[1.45] text-ink-3">{{ t('transfers.stopHint') }}</span>
    </div>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('transfers.note')"
      opt
      ><TextArea
        :id="id"
        v-model="note"
        data-testid="tr-note"
    /></Field>
    <DangerBox
      v-if="!isNew"
      :title="t('fa.xfer.deleteHead')"
      :text="t('fa.xfer.deleteText')"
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
      <!-- the past-month line holds its place (empty when there is nothing to say), so the buttons never move -->
      <span
        class="min-w-0 grow text-13 font-semibold text-ink-3 text-warn-ink!"
        role="status"
        data-testid="past-warn"
        >{{ pastWarn }}</span
      >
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
        @click="ed.save"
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
