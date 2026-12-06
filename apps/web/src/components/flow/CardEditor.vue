<script setup lang="ts">
import { addYm, cardBillDate, needsHolidays, usagePeriod, ymd } from '@allot/core/calc'
import type { Card } from '@allot/core/data/types'
// 카드 추가·수정 (spec 013 S-13, spec 018 S-2/S-4; 0.1.10 rebuild in the kit's large dialog): name*, last 4 digits, the
// paying account (its bill leaves that account; none allowed), the billing day (empty = the settings' billing day), the
// first day of the usage period (empty = none) with the line of today's period and its bill, memo. useEditor; the API
// decides what is valid (last 4 digits, day 1–31) and its message is shown. Delete asks first; the API refuses it while a
// buffer use goes through the card; otherwise the spendings that named it lose the card (their rounds stay as saved).
// The card the month basis counts by (설정 › 달의 기준 › 카드 집계): a save that changes its first day of use, and deleting
// it, are asked first with the question of a change of the basis (spec 018 S-4, review 2 F-2); cancelled, nothing is
// saved or deleted. A save is asked only for a card the editor would send: what the fields lack (the name) is said first.
import { computed, ref, watch } from 'vue'

import { t } from '../../i18n'
import { offDays } from '../../lib/holidays-lazy'
import { monthChange } from '../../lib/month'
import { localToday } from '../../lib/now'
import { store } from '../../lib/store'
import { useEditor } from '../../lib/useEditor'
import Button from '../ui/Button.vue'
import DangerBox from '../ui/DangerBox.vue'
import Dialog from '../ui/Dialog.vue'
import Dropdown from '../ui/Dropdown.vue'
import Field from '../ui/Field.vue'
import KvTiles from '../ui/KvTiles.vue'
import Note from '../ui/Note.vue'
import TextArea from '../ui/TextArea.vue'
import TextInput from '../ui/TextInput.vue'

const props = defineProps<{ initial: Card | null }>()
const emit = defineEmits<{ close: [] }>()

const blank = (): Card => ({
  id: '',
  name: '',
  last4: '',
  accountId: null,
  billingDay: null,
  usageFrom: null,
  note: '',
})
const check = (c: Card) => (!c.name.trim() ? t('accounts.cardEditor.needName') : null)
const ed = useEditor('cards', blank, check)
const edit = ed.item
ed.open(props.initial ?? undefined)
watch(edit, (v) => {
  if (!v) emit('close')
})
const isNew = !props.initial
const title = props.initial ? t('accounts.cardEditor.editTitle') : t('accounts.cardEditor.addTitle')

const ask = ref<{ before: string; after: string; run: () => Promise<unknown> } | null>(null)
function askOr(
  cards: (id: string) => Parameters<typeof monthChange>[0]['cards'],
  run: () => Promise<unknown>,
) {
  const c = edit.value
  const change = c?.id ? monthChange({ cards: cards(c.id) }) : null
  if (change) ask.value = { ...change, run }
  else void run()
}
function saveAsked() {
  const problem = edit.value ? check(edit.value) : null
  if (problem) return (ed.error.value = problem)
  askOr((id) => store.cards.map((x) => (x.id === id ? edit.value! : x)), ed.save)
}
const askDel = ref(false)
function removeAsked() {
  askDel.value = false
  askOr((id) => store.cards.filter((x) => x.id !== id), ed.remove)
}
async function confirmAsk() {
  const a = ask.value
  if (!a) return
  ask.value = null
  await a.run()
}

const last4 = computed({
  get: () => edit.value?.last4 ?? '',
  set: (v: string) => {
    edit.value!.last4 = v
  },
})
const note = computed({
  get: () => edit.value?.note ?? '',
  set: (v: string) => {
    edit.value!.note = v
  },
})
// '' in a drawn select is "none" (null); the days are their numbers' text
const account = computed({
  get: () => edit.value?.accountId ?? '',
  set: (v: string) => {
    edit.value!.accountId = v || null
  },
})
const accountOpts = computed(() => [
  ['', t('accounts.cardEditor.accountNone')] as const,
  ...store.accounts.map((a) => [a.id, a.name] as const),
])
const days = (none: string) => [
  ['', none] as const,
  ...Array.from(
    { length: 31 },
    (_, i) => [String(i + 1), t('accounts.cards.dayOf', { n: i + 1 })] as const,
  ),
]
const day = computed({
  get: () => (edit.value?.billingDay != null ? String(edit.value.billingDay) : ''),
  set: (v: string) => {
    edit.value!.billingDay = v ? Number(v) : null
  },
})
const dayOpts = computed(() =>
  days(t('accounts.cardEditor.dayDefault', { n: store.settings.billingDay })),
)
const usage = computed({
  get: () => (edit.value?.usageFrom != null ? String(edit.value.usageFrom) : ''),
  set: (v: string) => {
    edit.value!.usageFrom = v ? Number(v) : null
  },
})
const usageOpts = computed(() => days(t('accounts.cardEditor.usageNone')))
/** The usage period that holds today and the bill it goes to, with the days picked here (not saved yet). */
const usageNow = computed(() => {
  const c = edit.value
  if (!c?.usageFrom) return ''
  const today = ymd(localToday())
  // the card's own usage period and bill, by dates: they do not follow the month basis (the calendar month only sets the holiday range)
  const ym = today.slice(0, 7)
  const off = needsHolidays(store.settings, store.schedules)
    ? (offDays(store.holidaySets, `${addYm(ym, -1)}-01`, `${addYm(ym, 4)}-01`) ?? new Set<string>())
    : new Set<string>()
  const p = usagePeriod(today, c.usageFrom)
  const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
  return t('accounts.cardEditor.usageNow', {
    start: md(p.start),
    end: md(p.end),
    bill: md(cardBillDate(today, c, store.settings, off)),
  })
})
</script>

<template>
  <Dialog
    v-if="edit"
    :title="title"
    :hint="t('accounts.cardEditor.desc')"
    @close="ed.close"
  >
    <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('accounts.cardEditor.name')"
        req
        ><TextInput
          :id="id"
          v-model="edit.name"
          autocomplete="off"
          :placeholder="t('accounts.cardEditor.namePh')"
          data-testid="cd-name"
      /></Field>
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('accounts.cardEditor.last4')"
        opt
        ><TextInput
          :id="id"
          v-model="last4"
          inputmode="numeric"
          autocomplete="off"
          :placeholder="t('accounts.editor.last4Ph')"
          data-testid="cd-last4"
      /></Field>
    </div>
    <Field
      class="gap-2!"
      v-slot="{ id, lid }"
      :label="t('accounts.cardEditor.account')"
      opt
      :hint="t('accounts.cardEditor.accountHint')"
      as-button
    >
      <Dropdown
        :id="id"
        v-model="account"
        :options="accountOpts"
        :title="t('accounts.cardEditor.account')"
        full
        :labelledby="lid"
        data-testid="cd-acc"
      />
    </Field>
    <Field
      class="gap-2!"
      v-slot="{ id, lid }"
      :label="t('accounts.cardEditor.day')"
      opt
      :hint="t('accounts.cardEditor.dayHint')"
      as-button
    >
      <Dropdown
        :id="id"
        v-model="day"
        :options="dayOpts"
        :title="t('accounts.cardEditor.day')"
        full
        :labelledby="lid"
        data-testid="cd-day"
      />
    </Field>
    <div
      data-testid="field"
      class="fld flex min-w-0 flex-col gap-2"
    >
      <Field
        class="gap-2!"
        v-slot="{ id, lid }"
        :label="t('accounts.cardEditor.usage')"
        opt
        :hint="`${t('accounts.cardEditor.usageHint')}\n${t('accounts.cardEditor.usageNote')}`"
        as-button
      >
        <Dropdown
          :id="id"
          v-model="usage"
          :options="usageOpts"
          :title="t('accounts.cardEditor.usage')"
          full
          :labelledby="lid"
          data-testid="cd-usage"
        />
      </Field>
      <!-- the line of today's period, only when a day is picked (no empty line held for it) -->
      <span
        v-if="usageNow"
        class="m-0 text-13 leading-[1.45] text-ink-3 text-label! tabular-nums"
        data-testid="cd-usage-now"
        >{{ usageNow }}</span
      >
    </div>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('accounts.cardEditor.note')"
      opt
      ><TextArea
        :id="id"
        v-model="note"
        data-testid="cd-note"
    /></Field>
    <DangerBox
      v-if="!isNew"
      :title="t('fa.card.deleteHead')"
      :text="t('fa.card.deleteText')"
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
        @click="saveAsked"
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
        @click="removeAsked"
        >{{ t('common.delete') }}</Button
      >
    </template>
  </Dialog>

  <!-- a change of what a month is (spec 018 S-4): the month names stay, the dates they stand for change -->
  <Dialog
    v-if="ask"
    :title="t('settings.general.monthAskTitle')"
    :width="520"
    data-testid="month-ask"
    @close="ask = null"
  >
    <Note>{{ t('settings.general.monthAskBody') }}</Note>
    <KvTiles
      :items="[
        { k: t('settings.general.monthAskBefore'), v: ask.before },
        { k: t('settings.general.monthAskAfter'), v: ask.after },
      ]"
    />
    <span class="text-13 text-ink-3">{{ t('settings.general.monthAskKept') }}</span>
    <template #foot>
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="ask = null"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="pri"
        :disabled="ed.busy.value"
        @click="confirmAsk"
        >{{ t('settings.general.monthAskOk') }}</Button
      >
    </template>
  </Dialog>
</template>
