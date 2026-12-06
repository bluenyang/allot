<script setup lang="ts">
import { phaseAt, phaseNumbers } from '@allot/core/calc'
import type { AllocationTarget, DayShift } from '@allot/core/data/types'
// 새로 보내기 (spec 019 S-15; 0.1.10 rebuild in the kit's large dialog): money sent every month from an account of 자금 흐름.
// From the pay account ('pay': 급여 통장, or the account the salary comes into) it is an allocation target: a fixed target
// to the account it goes to, in the mode 고정 금액 (its amount goes into the phase of the month looked at, in one change set
// with the target: `newTargetOps` + `saveBatch`) or 나가는 만큼 (S-15: what leaves that account). From any other account it
// is a regular transfer (spec 019 S-8: amount, day and its weekend rule, start and stop month). The API decides what is
// valid; the checks here only say what is missing before a request (as before). A past start month is said in the foot.
import { computed, ref, watch } from 'vue'

import { t } from '../../i18n'
import { startsInPast, thisYm } from '../../lib/month'
import { newTargetOps } from '../../lib/send-change'
import { saveBatch, saveItem, store } from '../../lib/store'
import Button from '../ui/Button.vue'
import Dialog from '../ui/Dialog.vue'
import Dropdown from '../ui/Dropdown.vue'
import Field from '../ui/Field.vue'
import HelpButton from '../ui/HelpButton.vue'
import MoneyInput from '../ui/MoneyInput.vue'
import MonthPicker from '../ui/MonthPicker.vue'
import Note from '../ui/Note.vue'
import Seg from '../ui/Seg.vue'
import TextArea from '../ui/TextArea.vue'
import TextInput from '../ui/TextInput.vue'

const props = defineProps<{ fromId: string; ym: string; payName: string }>()
const emit = defineEmits<{ close: [] }>()

const now = thisYm()
const payAcc = computed(() =>
  store.accounts.some((a) => a.id === store.settings.payAccountId)
    ? store.settings.payAccountId!
    : null,
)
/** 'pay' = the pay account; else an account id */
const from = ref(props.fromId && props.fromId !== payAcc.value ? props.fromId : 'pay')
const to = ref('')
const name = ref('')
const how = ref<'amount' | 'outgo'>('amount')
const amount = ref<number | null>(null)
const day = ref(String(store.settings.transferDay))
const fromYm = ref(props.ym)
const stop = ref('')
const shift = ref<DayShift>('none')
const note = ref('')
const error = ref('')
const busy = ref(false)
const isPay = computed(() => from.value === 'pay')
const fromOpts = computed(() => [
  ['pay', props.payName] as const,
  ...store.accounts.filter((a) => a.id !== payAcc.value).map((a) => [a.id, a.name] as const),
])
const toOpts = computed(() => [
  ['', t('flow.send.pick')] as const,
  ...store.accounts
    .filter((a) => a.id !== (isPay.value ? payAcc.value : from.value))
    .map((a) => [a.id, a.name] as const),
])
watch(from, () => {
  if (to.value && !toOpts.value.some((o) => o[0] === to.value)) to.value = ''
})
// the name follows the account it goes to until the user types one
let autoName = ''
watch(to, (id) => {
  const n = store.accounts.find((a) => a.id === id)?.name ?? ''
  if (!name.value.trim() || name.value === autoName) name.value = n
  autoName = n
})
const phase = computed(() => phaseAt(store.phases, props.ym))
const phaseLabel = computed(() =>
  phase.value
    ? t('flow.phaseChip', {
        n: phaseNumbers(store.phases)[phase.value.id] ?? 0,
        name: phase.value.name,
      })
    : '',
)
const HOWS = computed(() =>
  (['amount', 'outgo'] as const).map((id) => ({ id, label: t(`flow.mode.${id}`) })),
)
const SHIFTS = computed(() =>
  (['before', 'none', 'after'] as const).map((id) => ({
    id,
    label: t(`settings.general.shiftShort.${id}`),
  })),
)
const dayOpts = Array.from(
  { length: 31 },
  (_, i) => [String(i + 1), t('transfers.dayOf', { n: i + 1 })] as const,
)
/** rc2-10 item 11: from the pay account it starts in the month looked at, from another account in its start month — a past one is said */
const pastWarn = computed(() =>
  startsInPast(isPay.value ? props.ym : fromYm.value) ? t('flow.pastWarn') : '',
)
function problem(): string | null {
  if (!to.value) return t('flow.send.needTo')
  if (!name.value.trim()) return t('transfers.needName')
  if (isPay.value) return null
  if (from.value === to.value) return t('transfers.sameAccount')
  if (typeof amount.value !== 'number' || !(amount.value >= 1)) return t('transfers.needAmount')
  if (!fromYm.value) return t('transfers.needFrom')
  if (stop.value && stop.value <= fromYm.value) return t('transfers.stopEarly')
  return null
}
async function save() {
  error.value = problem() ?? ''
  if (error.value) return
  busy.value = true
  try {
    if (isPay.value) {
      // the target sends from the month looked at: the months before keep their numbers (rc2-7c, review rc2-r4 F-2)
      const ops = newTargetOps(
        store.phases,
        {
          name: name.value.trim(),
          accountId: to.value,
          amountMode: how.value,
          amount: typeof amount.value === 'number' ? amount.value : 0,
          note: note.value,
        },
        props.ym,
      )
      if (ops.length > 1) await saveBatch(ops)
      else await saveItem('targets', { id: '', ...(ops[0]!.data as Omit<AllocationTarget, 'id'>) })
    } else {
      await saveItem('transfers', {
        id: '',
        name: name.value.trim(),
        fromAccountId: from.value,
        toAccountId: to.value,
        amount: amount.value as number,
        day: Number(day.value),
        fromYm: fromYm.value,
        stopYm: stop.value || null,
        shift: shift.value,
        note: note.value,
      })
    }
    emit('close')
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <Dialog
    :title="t('flow.send.title')"
    :hint="t('flow.send.desc')"
    :width="680"
    data-testid="send-dialog"
    @close="emit('close')"
  >
    <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
      <Field
        class="gap-2!"
        v-slot="{ id, lid }"
        :label="t('flow.send.from')"
        req
        as-button
      >
        <Dropdown
          :id="id"
          v-model="from"
          :options="fromOpts"
          :title="t('flow.send.from')"
          full
          :labelledby="lid"
          data-testid="tr-from"
        />
      </Field>
      <Field
        class="gap-2!"
        v-slot="{ id, lid }"
        :label="t('flow.send.to')"
        req
        as-button
      >
        <Dropdown
          :id="id"
          v-model="to"
          :options="toOpts"
          :title="t('flow.send.to')"
          full
          :labelledby="lid"
          data-testid="tr-to"
        />
      </Field>
    </div>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('flow.send.name')"
      req
      ><TextInput
        :id="id"
        v-model="name"
        autocomplete="off"
        :maxlength="60"
        :placeholder="t('flow.send.namePh')"
        data-testid="tr-name"
    /></Field>
    <template v-if="isPay">
      <div
        data-testid="field"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="sd-how-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('flow.send.how')
          }}<HelpButton
            v-if="how !== 'amount'"
            :text="t('flow.send.outgoHint')"
        /></span>
        <Seg
          class="flex! w-full!"
          v-model="how"
          :items="HOWS"
          labelledby="sd-how-l"
          data-testid="send-how"
        />
      </div>
      <Field
        class="gap-2!"
        v-if="how === 'amount' && phase"
        v-slot="{ id }"
        :label="t('transfers.amount')"
        :hint="t('flow.send.fixedHint', { phase: phaseLabel })"
      >
        <MoneyInput
          :id="id"
          v-model="amount"
          data-testid="tr-amount"
        />
      </Field>
      <Note
        v-else-if="how === 'amount'"
        data-testid="send-no-phase"
        >{{ t('flow.send.noPhaseHint') }}</Note
      >
      <span class="text-13 text-ink-3">{{
        t('flow.send.payDay', { n: store.settings.transferDay })
      }}</span>
    </template>
    <template v-else>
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
            id="sd-shift-l"
            class="m-0 block text-13 font-semibold text-label"
            >{{ t('settings.general.shiftLabel') }}</span
          >
          <Seg
            class="flex! w-full!"
            v-model="shift"
            :items="SHIFTS"
            labelledby="sd-shift-l"
            data-testid="tr-shift"
          />
        </div>
      </div>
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
      <span class="text-13 text-ink-3"
        >{{ t('transfers.dayHint') }} {{ t('transfers.stopHint') }}</span
      >
    </template>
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
    <Note
      v-if="error"
      warn
      role="alert"
      >{{ error }}</Note
    >
    <template #foot>
      <span
        class="min-w-0 grow text-13 font-semibold text-ink-3 text-warn-ink!"
        role="status"
        data-testid="past-warn"
        >{{ pastWarn }}</span
      >
      <Button
        sm
        kind="ghost"
        @click="emit('close')"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="pri"
        :disabled="busy"
        @click="save"
        >{{ t('flow.send.add') }}</Button
      >
    </template>
  </Dialog>
</template>
