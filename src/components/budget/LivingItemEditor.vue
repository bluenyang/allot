<script setup lang="ts">
import {
  baseAmount,
  chipOf,
  chipValue,
  fromChoice,
  fromOf,
  type Chip,
  type ChipPick,
  type FromChoice,
} from '@allot/core/budget-page'
import { addYm, livingAt, phaseAt, phaseNumbers } from '@allot/core/calc'
import type { LivingItem } from '@allot/core/data/types'
// 생활비 항목 추가·수정 (spec 013 S-2, S-4; spec 022 R-4, R-5: master's LivingItemEditor in the kit's large dialog, every
// field kept). Step 1: 분류 (chips 식비·교통·용돈·생필품·기타; 기타 → free text; pressing the chosen chip again chooses none;
// a stored value that is no chip stays as typed), 이름, 주로 쓰는 결제 수단 (chips, optional, pressing the chosen one
// clears it; a stored value that is no chip is kept as an extra chip). Step 2: 매달 금액, 언제부터 (this or next month, or
// the stored month as it is — null stays null), 구간별 금액 (optional, one field per phase; empty = the monthly amount),
// 메모. Delete asks first. Every change goes to the API (useEditor).
import { computed, ref, watch } from 'vue'

import { t, type MessageKey } from '../../i18n'
import { wonText } from '../../lib/format'
import { thisYm } from '../../lib/month'
import { store } from '../../lib/store'
import { useEditor } from '../../lib/useEditor'
import Button from '../ui/Button.vue'
import Chips from '../ui/Chips.vue'
import DangerBox from '../ui/DangerBox.vue'
import Dialog from '../ui/Dialog.vue'
import Field from '../ui/Field.vue'
import HelpButton from '../ui/HelpButton.vue'
import MoneyInput from '../ui/MoneyInput.vue'
import Note from '../ui/Note.vue'
import Seg from '../ui/Seg.vue'
import TextArea from '../ui/TextArea.vue'
import TextInput from '../ui/TextInput.vue'

const props = defineProps<{ initial: LivingItem | null }>()
const emit = defineEmits<{ close: [] }>()

const now = thisYm()
const KIND_IDS = ['food', 'transit', 'allowance', 'goods', 'other'] as const
const METHOD_IDS = ['debit', 'credit', 'cash', 'transfer'] as const
// The chip labels are the words stored in the free-text field, in the screen language when the editor opens.
const kinds: Chip[] = KIND_IDS.map((id) => ({
  id,
  label: t(`budget.kinds.living.${id}` as MessageKey),
}))
const otherLabel = kinds.find((k) => k.id === 'other')!.label
const methods: Chip[] = METHOD_IDS.map((id) => ({
  id,
  label: t(`budget.methods.${id}` as MessageKey),
}))

const blank = (): LivingItem => ({
  id: '',
  name: '',
  kind: '',
  payMethod: '',
  amount: '' as unknown as number,
  from: addYm(now, 1),
  code: null,
  note: '',
  amounts: {},
})
const step = ref(1)
function validate(x: LivingItem) {
  if (!x.name.trim()) {
    step.value = 1
    return t('budget.editor.needName')
  }
  if (typeof x.amount !== 'number') {
    step.value = 2
    return t('budget.editor.needAmount')
  }
  return null
}
const ed = useEditor('livingItems', blank, validate)
const edit = ed.item
ed.open(props.initial ?? undefined)
if (edit.value) {
  edit.value.note ??= ''
  edit.value.amounts ??= {}
}
watch(edit, (v) => {
  if (!v) emit('close')
})
const isNew = !props.initial
const title = props.initial
  ? t('budget.editor.editLiving', { name: props.initial.name })
  : t('budget.editor.addLiving')
const steps = computed(() => [t('budget.editor.stepBasic'), t('budget.editor.stepAmount')])

// ---------- step 1 ----------
const kindPick = ref<ChipPick>(
  isNew ? { id: kinds[0]!.id, text: '' } : chipOf(props.initial!.kind, kinds, 'other'),
)
const kindModel = computed({
  get: () => kindPick.value.id ?? '',
  set: (id: string) => {
    kindPick.value = { id, text: kindPick.value.text }
  },
})
const kindText = computed({
  get: () => kindPick.value.text,
  set: (v: string) => {
    kindPick.value = { id: kindPick.value.id, text: v }
  },
})
const clearKind = () => {
  kindPick.value = { id: null, text: kindPick.value.text }
}
/** A stored pay method that is none of the chips: shown as one more chip so it is kept. */
const extraMethod =
  props.initial?.payMethod && !methods.some((m) => m.label === props.initial!.payMethod)
    ? props.initial.payMethod
    : ''
const methodChips = computed(() =>
  [...methods.map((m) => m.label), ...(extraMethod ? [extraMethod] : [])].map((x) => ({
    id: x,
    label: x,
  })),
)
const method = computed({
  get: () => edit.value?.payMethod ?? '',
  set: (v: string) => {
    edit.value!.payMethod = v
  },
})
const clearMethod = () => {
  edit.value!.payMethod = ''
}
function next() {
  if (!edit.value!.name.trim()) {
    ed.error.value = t('budget.editor.needName')
    return
  }
  ed.error.value = ''
  step.value = 2
}

// ---------- step 2 ----------
const amount = computed({
  get: () => (typeof edit.value!.amount === 'number' ? edit.value!.amount : null),
  set: (v: number | null) => {
    edit.value!.amount = (v ?? '') as number
  },
})
const others = computed(
  () =>
    livingAt(
      store.livingItems.filter((x) => x.id !== edit.value?.id),
      store.phases,
      now,
    ).sum,
)
const keptFrom = props.initial ? props.initial.from : null
const fromSel = ref<FromChoice>(props.initial ? fromChoice(props.initial.from, now) : 'next')
const fromOpts = computed(() => [
  ...(props.initial && fromChoice(keptFrom, now) === 'kept'
    ? [
        {
          id: 'kept' as FromChoice,
          label: keptFrom
            ? t('budget.editor.fromKept', { ym: keptFrom })
            : t('budget.editor.fromStart'),
        },
      ]
    : []),
  { id: 'now' as FromChoice, label: t('budget.editor.fromNow') },
  { id: 'next' as FromChoice, label: t('budget.editor.fromNext') },
])
const numbers = computed(() => phaseNumbers(store.phases))
const phaseList = computed(() =>
  [...store.phases].sort((a, b) => (numbers.value[a.id] ?? 0) - (numbers.value[b.id] ?? 0)),
)
const phaseValue = (id: string) => edit.value!.amounts[id] ?? null
function setPhase(id: string, v: number | null) {
  if (v === null) delete edit.value!.amounts[id]
  else edit.value!.amounts[id] = v
}
const note = computed({
  get: () => edit.value?.note ?? '',
  set: (v: string) => {
    edit.value!.note = v
  },
})

function save() {
  const x = edit.value
  if (!x) return
  x.kind = chipValue(kindPick.value, kinds, 'other', otherLabel)
  x.from = fromOf(fromSel.value, keptFrom, now)
  void ed.save()
}

// ---------- delete ----------
const askDel = ref(false)
const delAmount = computed(() =>
  props.initial ? baseAmount(props.initial, phaseAt(store.phases, now)).amount : 0,
)
async function confirmDelete() {
  askDel.value = false
  await ed.remove()
}
</script>

<template>
  <Dialog
    v-if="edit"
    :title="title"
    :hint="t('budget.v.editorDescLiving')"
    :width="680"
    :steps="steps"
    :step="step"
    data-testid="living-editor"
    @close="ed.close"
  >
    <template v-if="step === 1">
      <div
        data-testid="field"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="lv-kind-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('budget.editor.kindLiving') }}</span
        >
        <Chips
          v-model="kindModel"
          :items="kinds"
          labelledby="lv-kind-l"
          clearable
          data-testid="lv-kind"
          @clear="clearKind"
        />
        <TextInput
          v-if="kindPick.id === 'other'"
          v-model="kindText"
          autocomplete="off"
          :placeholder="t('budget.editor.kindOther')"
          :aria-label="t('budget.editor.kindOther')"
          data-testid="lv-kind-other"
        />
      </div>
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('budget.editor.name')"
        req
      >
        <TextInput
          :id="id"
          v-model="edit.name"
          autocomplete="off"
          :placeholder="t('budget.editor.namePhLiving')"
          data-testid="lv-name"
        />
      </Field>
      <div
        data-testid="field"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="lv-pm-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('budget.editor.payMethod') }}
          <span class="font-medium text-ink-3">{{ t('kit.optional') }}</span></span
        >
        <Chips
          v-model="method"
          :items="methodChips"
          labelledby="lv-pm-l"
          clearable
          data-testid="lv-method"
          @clear="clearMethod"
        />
        <span class="m-0 text-13 leading-[1.45] text-ink-3">{{
          t('budget.editor.payMethodHint')
        }}</span>
      </div>
    </template>

    <template v-else>
      <div
        data-testid="field"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          class="m-0 block text-13 font-semibold text-label"
          ><label for="lv-amount">{{ t('budget.editor.amountLiving') }}</label
          ><span
            class="text-warn-ink"
            aria-hidden="true"
            >*</span
          > <HelpButton :text="t('budget.editor.amountTipLiving', { others: wonText(others) })"
        /></span>
        <MoneyInput
          id="lv-amount"
          v-model="amount"
          data-testid="lv-amount"
        />
      </div>
      <div
        data-testid="field"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="lv-from-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('budget.editor.from') }}</span
        >
        <Seg
          class="flex! w-full!"
          v-model="fromSel"
          :items="fromOpts"
          labelledby="lv-from-l"
          data-testid="lv-from"
        />
        <span class="m-0 text-13 leading-[1.45] text-ink-3">{{ t('budget.v.fromHint') }}</span>
      </div>
      <div
        data-testid="field"
        v-if="phaseList.length"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('budget.editor.phases') }}
          <span class="font-medium text-ink-3">{{ t('kit.optional') }}</span></span
        >
        <span class="m-0 text-13 leading-[1.45] text-ink-3">{{
          t('budget.editor.phasesHint')
        }}</span>
        <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
          <Field
            class="gap-2!"
            v-for="p in phaseList"
            :key="p.id"
            v-slot="{ id }"
            :label="t('budget.editor.phaseLabel', { n: numbers[p.id] ?? 0, name: p.name })"
            :hint="
              p.to
                ? t('budget.editor.phaseRange', { from: p.from, to: p.to })
                : t('budget.editor.phaseOpen', { from: p.from })
            "
          >
            <MoneyInput
              :id="id"
              :model-value="phaseValue(p.id)"
              :data-testid="`lv-ph-${p.id}`"
              @update:model-value="setPhase(p.id, $event)"
            />
          </Field>
        </div>
      </div>
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('budget.editor.note')"
        opt
        ><TextArea
          :id="id"
          v-model="note"
          :placeholder="t('budget.editor.notePh')"
          data-testid="lv-note"
      /></Field>
    </template>

    <DangerBox
      v-if="!isNew"
      :title="t('budget.editor.deleteLiving')"
      :text="t('budget.editor.deleteLivingText')"
    >
      <Button
        sm
        kind="bad"
        icon="trash"
        data-testid="lv-delete"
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
      <Button
        v-if="step > 1"
        sm
        icon="chev-l"
        @click="step = 1"
        >{{ t('common.back') }}</Button
      >
      <span class="grow text-13 text-ink-3">{{
        step < 2 ? t('common.stepOf', { n: step, total: 2 }) : t('budget.v.saveNow')
      }}</span>
      <Button
        sm
        kind="ghost"
        @click="ed.close"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        v-if="step < 2"
        sm
        kind="pri"
        icon-end="chev-r"
        data-testid="lv-next"
        @click="next"
        >{{ t('common.next') }}</Button
      >
      <Button
        v-else
        sm
        kind="pri"
        :disabled="ed.busy.value"
        data-testid="lv-save"
        @click="save"
        >{{ t('common.save') }}</Button
      >
    </template>
  </Dialog>

  <Dialog
    v-if="askDel && edit && props.initial"
    :title="t('budget.editor.deleteTitleLiving', { name: props.initial.name })"
    :width="480"
    @close="askDel = false"
  >
    <Note>{{ t('budget.editor.deleteBodyLiving', { amount: wonText(delAmount) }) }}</Note>
    <template #foot>
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="askDel = false"
        >{{ t('budget.editor.keep') }}</Button
      >
      <Button
        sm
        kind="danger"
        :disabled="ed.busy.value"
        data-testid="lv-delete-yes"
        @click="confirmDelete"
        >{{ t('common.delete') }}</Button
      >
    </template>
  </Dialog>
</template>
