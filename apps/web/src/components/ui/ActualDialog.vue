<script setup lang="ts">
// 실제 금액 넣기 창 (board K-receipt dialog, .adlg): what the expected amount was, the actual amount (and how it differs),
// the date, where it came from (영수증 · 직접 입력 · 에이전트; a new one starts at 직접 입력), a memo, and what this amount
// changes. 예상으로 되돌리기 ("아직 안 들어옴" for the salary) removes an actual amount that is in. An empty amount is refused
// with the old message, as the dialog before the rebuild did (it is never saved as ₩0). `others`: an income's other
// amounts written that month (several add up): the difference counts them, a new one starts at what is still missing,
// the line under the amount says so, and the revert removes this one alone ("이 금액 지우기"), as before the rebuild.
import { computed, ref, watch } from 'vue'

import { t } from '../../i18n'
import Button from './Button.vue'
import DateField from './DateField.vue'
import Dialog from './Dialog.vue'
import Dropdown from './Dropdown.vue'
import Field from './Field.vue'
import Icon from './Icon.vue'
import type { Actual } from './mark'
import MoneyInput from './MoneyInput.vue'
import Note from './Note.vue'
import { won } from './num'
import ResultBox from './ResultBox.vue'
import SumLine from './SumLine.vue'
import TextArea from './TextArea.vue'

const props = defineProps<{
  name: string
  when?: string
  est: number
  act?: Actual | null
  income?: boolean
  /** the salary: its revert reads "아직 안 들어옴" */
  salary?: boolean
  /** the sum of the other amounts written for the same income that month */
  others?: number
  date?: string
  today: string
  effect?: (amt: number) => { k: string; v: string; fg?: string; sub?: string } | null
  /** a receipt-photo area that is not there yet (spec 022 R-6): its words; drawn faint with 준비 중, not pressable */
  receiptSoon?: string
  /** a save or revert is on its way: the buttons are off, so a second click records nothing twice */
  busy?: boolean
}>()
const emit = defineEmits<{ close: []; save: [act: Actual]; clear: [] }>()
const others = computed(() => props.others ?? 0)
const amt = ref<number | null>(
  props.act?.amt ?? (others.value ? Math.max(0, props.est - others.value) : props.est),
)
const date = ref(props.act?.date ?? props.date ?? '')
const src = ref<'receipt' | 'manual' | 'agent'>(props.act?.src ?? 'manual')
const memo = ref(props.act?.memo ?? '')
const d = computed(() => others.value + (amt.value ?? 0) - props.est)
const bad = computed(() => (props.income ? d.value < 0 : d.value > 0))
const diffLabel = computed(
  () =>
    (d.value === 0
      ? '예상과 같아요'
      : `예상보다 ${d.value > 0 ? '+' : '−'}₩${Math.abs(d.value).toLocaleString('ko-KR')}`) +
    (others.value ? ` · ${t('actual.others', { amount: won(others.value) })}` : ''),
)
const dfg = computed(() =>
  d.value === 0
    ? 'text-ink-3'
    : bad.value
      ? props.income
        ? 'text-warn-ink'
        : 'text-spend-ink'
      : 'text-income-ink',
)
const eff = computed(() => props.effect?.(amt.value ?? 0) ?? null)
const SRC = [
  ['receipt', '영수증'],
  ['manual', '직접 입력'],
  ['agent', '에이전트'],
] as const
const error = ref('')
watch(amt, () => {
  error.value = ''
})
function save() {
  if (props.busy) return
  if (amt.value === null) return void (error.value = t('actual.needAmount'))
  emit('save', { amt: amt.value, date: date.value, src: src.value, memo: memo.value.trim() })
}
const title = computed(() => `${props.act ? t('kit.actEdit') : t('kit.actAdd')} · ${props.name}`)
</script>

<template>
  <Dialog
    :title="title"
    :width="600"
    @close="emit('close')"
  >
    <div
      data-adlg
      class="group/adlg contents"
    >
      <SumLine
        :name="name"
        :sub="when"
        :label="t('kit.est')"
        :value="won(est)"
      />
      <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-3 max-[760px]:grid-cols-[1fr]">
        <Field
          class="gap-2!"
          v-slot="{ id }"
          label="실제 금액"
          req
          ><MoneyInput
            :id="id"
            v-model="amt"
          /><span
            :class="dfg"
            class="m-0 text-13 leading-[1.45] text-ink-3 tabular-nums"
            >{{ diffLabel }}</span
          ></Field
        >
        <Field
          class="gap-2!"
          v-slot="{ id, lid }"
          label="날짜"
          hint="결제한 날 · 영수증의 날짜"
          as-button
          ><DateField
            :id="id"
            v-model="date"
            :labelledby="lid"
            :today="today"
            clearable
        /></Field>
      </div>
      <div
        v-if="receiptSoon"
        class="flex min-h-14 cursor-default flex-row items-center justify-center gap-1.5 rounded-[10px] border-2 [border-width:1.5px] border-dashed border-line-2 bg-soft p-3 text-center text-ink-3 hover:border-line-2 hover:bg-soft"
        role="note"
        :aria-label="`${receiptSoon} · ${t('shell.soon')}`"
      >
        <Icon
          class="text-ink-3"
          name="receipt"
        /><b class="text-14 text-ink-3">{{ receiptSoon }}</b
        ><span
          class="rounded-full bg-card px-1.75 py-0.25 text-11 font-semibold whitespace-nowrap text-ink-3"
          >{{ t('shell.soon') }}</span
        >
      </div>
      <Field
        class="gap-2!"
        v-slot="{ id, lid }"
        label="출처"
        hint="영수증 분석 · 직접 입력 · 에이전트가 넣은 값"
        as-button
        ><Dropdown
          :id="id"
          v-model="src"
          :options="SRC"
          title="출처"
          full
          :labelledby="lid"
      /></Field>
      <Field
        class="gap-2!"
        v-slot="{ id }"
        label="메모"
        opt
        ><TextArea
          :id="id"
          v-model="memo"
          placeholder="예: 부가세 포함 · 환율 차이"
      /></Field>
      <ResultBox
        v-if="eff"
        :label="eff.k"
        :value="eff.v"
        :color="eff.fg"
        :hint="eff.sub"
      />
      <Note
        v-if="error"
        warn
        role="alert"
        >{{ error }}</Note
      >
    </div>
    <template #foot>
      <button
        v-if="act"
        class="sm inline-flex h-10 items-center justify-center gap-1.5 rounded-[8px] border border-transparent bg-transparent px-4 py-0 text-14 font-medium whitespace-nowrap text-ink-2 text-warn-ink! no-underline hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50"
        type="button"
        :disabled="busy"
        @click="emit('clear')"
      >
        {{ others ? t('actual.removeOne') : salary ? t('actual.notYet') : t('actual.revert') }}
      </button>
      <span class="grow text-13 text-ink-3">{{
        act ? '고친 값은 변경 내역에 남아요' : '저장하면 이 금액으로 계산해요'
      }}</span>
      <button
        class="sm inline-flex h-10 items-center justify-center gap-1.5 rounded-[8px] border border-line bg-card px-4 py-0 text-14 font-medium whitespace-nowrap text-ink no-underline hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50"
        type="button"
        @click="emit('close')"
      >
        {{ t('common.cancel') }}
      </button>
      <Button
        sm
        kind="pri"
        :disabled="busy"
        @click="save"
      >
        {{ t('common.save') }}
      </Button>
    </template>
  </Dialog>
</template>
