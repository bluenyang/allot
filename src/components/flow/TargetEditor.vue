<script setup lang="ts">
// 분배 대상 추가·수정 (spec 019 S-19, S-25, S-26, S-30, S-34, rc2-7b, rc2-10 item 11; 0.1.10 rebuild in the kit's large
// dialog, a port of the old 돈의 흐름 target editor): name*, icon (the default of its label when none), the label
// (생활·구독·저축·투자·기타; 생활·구독 marked "(이미 있음)" when another target has it, still choosable: the server answers),
// the account* (the pay account and "연결 안 함" listed but not choosable, each saying why), how the amount is found
// (고정 / 나가는 만큼 / 여유 전부, for the labels that have a mode; 저축·투자 read their items' sum), the hint under it held
// at a fixed height, the memo, and the months it sends in (empty = no bound, null). Saved through useEditor; the API
// decides what is valid and its message is shown. A start month before this month is said in the foot, never refused.
import { computed, ref, watch } from 'vue'

import type { AllocationKind, AllocationTarget, TargetAmountMode } from '../../data/types'
import { t } from '../../i18n'
import { modeOf, outgoCarriers } from '../../lib/calc'
import { fmtMoney } from '../../lib/display'
import { knownIcon, targetDefault } from '../../lib/icon-pick'
import { moneyFlow } from '../../lib/money-flow'
import { startsInPast, thisYm } from '../../lib/month'
import { store } from '../../lib/store'
import { useEditor } from '../../lib/useEditor'
import Button from '../ui/Button.vue'
import DangerBox from '../ui/DangerBox.vue'
import Dialog from '../ui/Dialog.vue'
import Dropdown from '../ui/Dropdown.vue'
import Field from '../ui/Field.vue'
import HelpButton from '../ui/HelpButton.vue'
import IconPicker from '../ui/IconPicker.vue'
import type { IconName } from '../ui/icons'
import MonthPicker from '../ui/MonthPicker.vue'
import Note from '../ui/Note.vue'
import ReadValue from '../ui/ReadValue.vue'
import Seg from '../ui/Seg.vue'
import TextArea from '../ui/TextArea.vue'
import TextInput from '../ui/TextInput.vue'

const props = defineProps<{
  initial: AllocationTarget | null
  /** a new target's account (the account card it was added from) */ accountId?: string | null
  ym: string
}>()
const emit = defineEmits<{ close: [] }>()

// spec 019 S-34 (the user's rule): a target is saved with an account (the server refuses one without)
const blank = (): AllocationTarget => ({
  id: '',
  name: '',
  kind: 'fixed',
  note: '',
  accountId: null,
  amountMode: 'amount',
  icon: null,
})
const ed = useEditor('targets', blank, (x) =>
  !x.name.trim() ? t('payroll.needName') : !x.accountId ? t('payroll.needAccount') : null,
)
const edit = ed.item
ed.open(props.initial ?? undefined)
if (edit.value && !props.initial && props.accountId) edit.value.accountId = props.accountId
watch(edit, (v) => {
  if (!v) emit('close')
})
const isNew = !props.initial
const title = props.initial ? t('payroll.editTarget') : t('payroll.addTarget')
const now = thisYm()

const isGroup = (k: AllocationKind) => k === 'saving' || k === 'invest'

// ---------- name and icon ----------
const fallback = computed(() => {
  const x = edit.value!
  return targetDefault(x, store.accounts.find((a) => a.id === x.accountId)?.use)
})
/** The icon shown: the stored one the picker knows, else the default (a stored name it does not know is kept until a pick, S-22). */
const iconDef = computed(() => !knownIcon(edit.value!.icon))
const icon = computed<IconName>({
  get: () => (knownIcon(edit.value!.icon) ?? fallback.value) as IconName,
  set: (v) => {
    edit.value!.icon = v
  },
})

// ---------- the label and the account ----------
// S-25, S-26 (W-18): the label (생활·구독·저축·투자·기타; 기타 = a fixed target, the remainder target shows as 기타) and, for
// 생활·구독·기타, how the amount is found. Every old kind is one of them.
type Label = 'living' | 'subscriptions' | 'saving' | 'invest' | 'other'
const LABELS: Label[] = ['living', 'subscriptions', 'saving', 'invest', 'other']
const labelOfKind = (k: AllocationKind): Label => (k === 'fixed' || k === 'remainder' ? 'other' : k)
// 저축·투자 may be on several accounts (spec 019 rc2-15b): only 생활·구독 are marked when another target has them
const labelOption = (l: Label) => {
  const name = t(`flow.label.${l}`)
  return (l === 'living' || l === 'subscriptions') &&
    store.targets.some((x) => x.kind === l && x.id !== edit.value?.id)
    ? t('payroll.kindExists', { kind: name })
    : name
}
const labelOpts = computed(() => LABELS.map((l) => [l, labelOption(l)] as const))
const label = computed<Label>({
  get: () => labelOfKind(edit.value!.kind),
  set: (l) => {
    const x = edit.value!
    if (l === 'other') {
      x.kind = x.kind === 'remainder' ? 'remainder' : 'fixed'
      return
    }
    // 여유 전부 is the remainder target, labelled 기타: another label takes that label's own way
    if (x.kind === 'remainder')
      x.amountMode = l === 'living' || l === 'subscriptions' ? 'outgo' : 'amount'
    x.kind = l
  },
})
// '' is "not linked" (null); a target opened without the key keeps it absent until a pick
const account = computed({
  get: () => edit.value!.accountId ?? '',
  set: (v: string) => {
    edit.value!.accountId = v || null
  },
})
// S-30: the account the salary comes into is shown, not chosen (the server refuses it too); S-34: '연결 안 함' is shown,
// not chosen — a target needs an account. Each says why.
const payAcc = computed(() => store.settings.payAccountId ?? '')
const accountOpts = computed(() => [
  ['', t('payroll.accountNone')] as const,
  ...store.accounts.map(
    (a) =>
      [a.id, a.id === payAcc.value ? t('payroll.accountIsPay', { name: a.name }) : a.name] as const,
  ),
])
const accountOff = computed(() => ['', ...(payAcc.value ? [payAcc.value] : [])])

// ---------- how the amount is found ----------
const MODES = computed(() =>
  (['amount', 'outgo', 'remainder'] as const).map((id) => ({ id, label: t(`flow.mode.${id}`) })),
)
const hasMode = computed(() => !isGroup(edit.value!.kind))
const mode = computed<TargetAmountMode>({
  get: () => modeOf(edit.value!),
  set: (v) => {
    const x = edit.value!
    x.amountMode = v
    // 여유 전부 is the remainder target (기타); leaving it makes the target a fixed one again
    if (v === 'remainder') x.kind = 'remainder'
    else if (x.kind === 'remainder') x.kind = 'fixed'
  },
})
/** What 나가는 만큼 would send this month (S-26): the parts of what leaves the chosen account, read from the month's plan. */
const outgoNow = computed(() => {
  const x = edit.value!
  if (!hasMode.value || mode.value !== 'outgo') return null
  const p = x.id ? moneyFlow(store, props.ym).plan.byTarget[x.id] : undefined
  return p ? p.own + p.card : 0
})
/** another 나가는 만큼 target already sends what leaves this account (S-26: one per account) */
const takenBy = computed(() => {
  const x = edit.value!
  if (!x.accountId || mode.value !== 'outgo') return ''
  const by = outgoCarriers(store.targets, store.accounts, props.ym).get(x.accountId)
  return by && by !== x.id ? (store.targets.find((y) => y.id === by)?.name ?? '') : ''
})
/** two steps (user, 2026-12-06: a long dialog is split into steps and scrolls inside): the target, then its months and memo */
const step = ref(1)
const steps = computed(() => [t('flow.targetSteps.basic'), t('flow.targetSteps.more')])
function next() {
  const x = edit.value!
  const err = !x.name.trim() ? t('payroll.needName') : !x.accountId ? t('payroll.needAccount') : ''
  ed.error.value = err
  if (!err) step.value = 2
}
/** the mode's explanation, in the ? help after its name (not a paragraph under the buttons) */
const modeHelp = computed(
  () =>
    `${!hasMode.value ? t(`payroll.kindHint.${edit.value!.kind}`) : t(`flow.modeHint.${mode.value}`)} ${t('payroll.onePerKind')}`,
)
/** the one short line under the mode: who already sends it, or this month's amount */
const modeLine = computed(() =>
  !hasMode.value
    ? ''
    : takenBy.value
      ? t('flow.modeTakenShort', { name: takenBy.value })
      : mode.value === 'outgo' && outgoNow.value !== null
        ? t('flow.modeNowShort', { amount: fmtMoney(outgoNow.value) })
        : '',
)
const modeHint = computed(() => {
  const x = edit.value!
  const head = !hasMode.value
    ? t(`payroll.kindHint.${x.kind}`)
    : takenBy.value
      ? t('flow.modeTaken', { name: takenBy.value })
      : mode.value === 'outgo' && outgoNow.value !== null
        ? t('flow.modeNow', { hint: t('flow.modeHint.outgo'), amount: fmtMoney(outgoNow.value) })
        : t(`flow.modeHint.${mode.value}`)
  return `${head} ${t('payroll.onePerKind')}`
})
const groupSum = computed(() =>
  t(edit.value!.kind === 'invest' ? 'payroll.detailInvest' : 'payroll.detailSaving'),
)

// ---------- memo and months ----------
const note = computed({
  get: () => edit.value!.note ?? '',
  set: (v: string) => {
    edit.value!.note = v
  },
})
// rc2-7b (S-16): '' in the month field is no bound (null)
const from = computed({
  get: () => edit.value!.fromYm ?? '',
  set: (v: string) => {
    edit.value!.fromYm = v || null
  },
})
const stop = computed({
  get: () => edit.value!.stopYm ?? '',
  set: (v: string) => {
    edit.value!.stopYm = v || null
  },
})
const showMonths = computed(() => hasMode.value && mode.value !== 'remainder')

/**
 * rc2-10 item 11: a target saved with a start month before this month changes the past months' numbers — said in the
 * foot before saving (never refused). For an edit, only when its label, mode, account or months changed.
 */
const pastWarn = computed(() => {
  const x = edit.value
  if (!x || !startsInPast(x.fromYm)) return ''
  const o = x.id ? store.targets.find((y) => y.id === x.id) : undefined
  const same =
    !!o &&
    o.kind === x.kind &&
    modeOf(o) === modeOf(x) &&
    (o.accountId ?? null) === (x.accountId ?? null) &&
    (o.fromYm ?? null) === (x.fromYm ?? null) &&
    (o.stopYm ?? null) === (x.stopYm ?? null)
  return same ? '' : t('flow.pastWarn')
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
    :hint="t('payroll.targetDesc')"
    :steps="steps"
    :step="step"
    @close="ed.close"
  >
    <template v-if="step === 1">
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('payroll.name')"
        req
        ><TextInput
          :id="id"
          v-model="edit.name"
          autocomplete="off"
          data-testid="tg-name"
      /></Field>
      <Field
        class="gap-2!"
        :label="t('kit.icon')"
        as-button
        ><IconPicker
          v-model="icon"
          :def="iconDef"
          can-def
          @def="edit.icon = null"
      /></Field>
      <!-- S-25, S-26: the label and the account, two to a row on a PC -->
      <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
        <Field
          class="gap-2!"
          v-slot="{ id, lid }"
          :label="t('flow.labelLabel')"
          as-button
        >
          <Dropdown
            :id="id"
            v-model="label"
            :options="labelOpts"
            :title="t('flow.labelLabel')"
            full
            :labelledby="lid"
            data-testid="target-label"
          />
        </Field>
        <Field
          class="gap-2!"
          v-slot="{ id, lid }"
          :label="t('payroll.colAccount')"
          req
          as-button
        >
          <Dropdown
            :id="id"
            v-model="account"
            :options="accountOpts"
            :off="accountOff"
            :title="t('payroll.colAccount')"
            full
            :labelledby="lid"
            data-testid="target-account"
          />
        </Field>
      </div>
      <!-- the mode row is always there (저축·투자: their items' sum, read only), and its hint keeps one height, so nothing
         under it moves when the label or the mode changes -->
      <div
        data-testid="field"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="tg-mode-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('flow.modeLabel') }}<HelpButton :text="modeHelp"
        /></span>
        <Seg
          class="flex! w-full!"
          v-if="hasMode"
          v-model="mode"
          :items="MODES"
          labelledby="tg-mode-l"
          data-testid="target-mode"
        />
        <ReadValue v-else>{{ groupSum }}</ReadValue>
        <span
          class="mhint m-0 text-13 leading-[1.45] text-ink-3"
          data-testid="mode-hint"
          :aria-description="modeHint"
          :style="takenBy ? { color: 'var(--warn-ink)' } : undefined"
          >{{ modeLine }}</span
        >
      </div>
    </template>
    <template v-else>
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('payroll.note')"
        opt
        ><TextArea
          :id="id"
          v-model="note"
          data-testid="tg-note"
      /></Field>
      <div
        data-testid="field"
        v-if="showMonths"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <div
          class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[repeat(2,_minmax(0,_1fr))]"
        >
          <Field
            class="gap-2!"
            :label="t('flow.range.from')"
            opt
            as-button
            ><MonthPicker
              v-model="from"
              :now="now"
              field
              clearable
              :placeholder="t('common.noMonth')"
              :group="t('flow.range.from')"
              data-testid="tg-from"
          /></Field>
          <Field
            class="gap-2!"
            :label="t('flow.range.stop')"
            opt
            as-button
            ><MonthPicker
              v-model="stop"
              :now="now"
              field
              clearable
              :placeholder="t('common.noMonth')"
              :group="t('flow.range.stop')"
              data-testid="tg-stop"
          /></Field>
        </div>
        <span class="m-0 text-13 leading-[1.45] text-ink-3">{{ t('flow.range.hint') }}</span>
      </div>
      <DangerBox
        v-if="!isNew"
        :title="t('fd.target.delHead')"
        :text="t('fd.target.delText')"
      >
        <Button
          sm
          kind="bad"
          icon="trash"
          @click="askDel = true"
          >{{ t('common.delete') }}</Button
        >
      </DangerBox>
    </template>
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
      <span
        class="grow text-13 text-ink-3"
        :style="pastWarn ? { color: 'var(--warn-ink)' } : undefined"
        data-testid="tg-past"
        >{{ pastWarn || t('common.stepOf', { n: step, total: 2 }) }}</span
      >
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
        data-testid="tg-next"
        @click="next"
        >{{ t('common.next') }}</Button
      >
      <Button
        v-else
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
        >{{ t('common.cancel') }}</Button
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

<style scoped>
/* the mode's one short line keeps its height, so the fields under it never move */
.mhint {
  min-height: 1.45em;
}
</style>
