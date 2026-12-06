<script setup lang="ts">
import {
  adjustOf,
  adjustPreview,
  adjustStart,
  pctOf,
  phaseScope,
  withAdjust,
  withTotal,
  withoutAdjust,
  type AdjustScope,
} from '@allot/core/budget-page'
import { groupAt, phaseNumbers, ymLabel } from '@allot/core/calc'
import type { AllocationTarget } from '@allot/core/data/types'
// 총액 수정 (spec 013 S-3, S-14; spec 022 R-4 in the kit's large dialog — a port of BudgetAdjustEditor's `total` mode): the
// Savings / Investment target in one month. "이번 달만" writes that month's adjustment (one row, `month-adjusts`) with its
// reason; "구간 N 끝까지" writes the amount of that month's phase with every other field of the phase as it was (offered
// only with a phase and in the ratio split: `phaseScope`), first when offered and no adjustment exists, and takes away the
// month's adjustment, which would hide the new amount. "조정 되돌리기" deletes the month's adjustment. The remainder
// before → after and each item's new amount are worked out on a copy of the state (`adjustPreview`). An emptied amount
// means 0; anything else goes to the API as typed and its message is shown.
import { computed, ref } from 'vue'

import { t, type MessageKey } from '../../i18n'
import { wonText } from '../../lib/format'
import { deleteItem, saveItem, sessionScope, store } from '../../lib/store'
import Button from '../ui/Button.vue'
import DangerBox from '../ui/DangerBox.vue'
import Dialog from '../ui/Dialog.vue'
import Field from '../ui/Field.vue'
import MoneyInput from '../ui/MoneyInput.vue'
import Note from '../ui/Note.vue'
import OpenLink from '../ui/OpenLink.vue'
import ReadValue from '../ui/ReadValue.vue'
import ResultBox from '../ui/ResultBox.vue'
import Seg from '../ui/Seg.vue'
import SumLine from '../ui/SumLine.vue'
import TextArea from '../ui/TextArea.vue'

const props = defineProps<{ target: AllocationTarget; ym: string }>()
const emit = defineEmits<{ close: [] }>()

const existing = adjustOf(store.monthAdjusts, props.ym, props.target.id)
const ps = phaseScope(props.target, store, props.ym)
const phase = 'phase' in ps ? ps.phase : null
const n = phase ? (phaseNumbers(store.phases)[phase.id] ?? 0) : 0
const group =
  props.target.kind === 'saving' || props.target.kind === 'invest' ? props.target.kind : null
const cat = group ? t(`budget.${group}.cat` as MessageKey) : ''

const start = adjustStart(store, props.ym, props.target)
const scope = ref<AdjustScope>(phase && !existing ? 'phase' : 'month')
const draft = ref<number | null>(
  scope.value === 'phase' && phase ? (phase.amounts[props.target.id] ?? 0) : start.current,
)
const reason = ref(existing?.reason ?? '')
const value = computed(() => (typeof draft.value === 'number' ? draft.value : 0))
const preview = computed(() =>
  adjustPreview(store, props.ym, props.target.id, value.value, scope.value),
)

const scopes = computed(() => [
  { id: 'month' as AdjustScope, label: t('budget.adjust.scopeMonth') },
  ...(phase ? [{ id: 'phase' as AdjustScope, label: t('budget.total.scopePhase', { n }) }] : []),
])
const scopeHint = computed(() => {
  if (scope.value === 'phase' && phase)
    return phase.to
      ? t('budget.total.scopeHint', { to: phase.to })
      : t('budget.total.scopeHintOpen')
  return t('budget.adjust.hintMonth', { ym: ymLabel(props.ym) })
})
const onlyMonth = 'reason' in ps ? ps.reason : null
const kindLabel = t(`payroll.kind.${props.target.kind}` as MessageKey)
const amountSplit = onlyMonth === 'amountSplit'
const itemRows = computed(() => {
  if (!group || (amountSplit && start.base <= 0)) return []
  const v = value.value
  const adjusts =
    scope.value === 'month'
      ? withAdjust(store.monthAdjusts, props.ym, props.target.id, v)
      : withoutAdjust(store.monthAdjusts, props.ym, props.target.id)
  const phases =
    scope.value === 'phase' && phase
      ? withTotal(store.phases, phase.id, props.target.id, v)
      : store.phases
  return groupAt(group, store.accounts, phases, store.targets, store.settings, props.ym, adjusts)
    .rows
})
const itemSum = computed(() => itemRows.value.reduce((a, r) => a + r.amount, 0))
const restName = computed(() => {
  const r = store.targets.find((x) => x.kind === 'remainder')
  return r ? t('budget.total.restOf', { name: r.name }) : t('budget.total.rest')
})
const signed = (x: number) => (x < 0 ? `−${wonText(-x)}` : wonText(x))
const baseLine =
  phase && !amountSplit ? t('budget.total.nowLine', { n, phase: phase.name }) : kindLabel

const error = ref('')
const busy = ref(false)
async function run(fn: () => Promise<unknown>) {
  busy.value = true
  error.value = ''
  try {
    await fn()
    emit('close')
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    busy.value = false
  }
}
function save() {
  const amount = value.value
  void run(async () => {
    if (scope.value === 'month') {
      await saveItem('monthAdjusts', {
        id: existing?.id ?? '',
        ym: props.ym,
        targetId: props.target.id,
        amount,
        reason: reason.value,
      })
      return
    }
    if (!phase) return
    const s = sessionScope()
    const next = withTotal(store.phases, phase.id, props.target.id, amount).find(
      (p) => p.id === phase.id,
    )!
    await saveItem('phases', next)
    if (existing && s.alive()) await deleteItem('monthAdjusts', existing.id)
  })
}
function revert() {
  if (existing) void run(() => deleteItem('monthAdjusts', existing.id))
}
</script>

<template>
  <Dialog
    :title="t('budget.total.title', { cat })"
    :hint="t('budget.total.desc', { cat })"
    data-testid="total-dialog"
    @close="emit('close')"
  >
    <Field
      class="gap-2!"
      :label="t('budget.total.now')"
      as-button
      :hint="
        existing
          ? t('budget.adjust.nowAdjusted', {
              ym: ymLabel(props.ym),
              amount: wonText(existing.amount),
            })
          : undefined
      "
    >
      <ReadValue
        ><span class="grow">{{ baseLine }}</span
        ><b class="tabular-nums">{{ wonText(start.base) }}</b></ReadValue
      >
    </Field>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('budget.total.value')"
      req
    >
      <MoneyInput
        :id="id"
        v-model="draft"
        data-testid="total-amount"
      />
      <span
        v-if="preview.parts"
        class="m-0 text-13 leading-[1.45] text-ink-3"
        data-testid="adjust-along"
        >{{
          t('budget.adjust.alongLine', {
            parts: wonText(preview.parts),
            total: wonText(value + (preview.parts ?? 0)),
          })
        }}</span
      >
      <span
        v-if="start.total"
        class="m-0 text-13 leading-[1.45] text-ink-3"
        >{{ t('budget.adjust.totalHint', { cat }) }}</span
      >
    </Field>
    <div
      data-testid="field"
      class="fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        id="tt-scope-l"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('budget.total.scope') }}</span
      >
      <Seg
        class="flex! w-full!"
        v-model="scope"
        :items="scopes"
        labelledby="tt-scope-l"
        data-testid="total-scope"
      />
      <span class="m-0 text-13 leading-[1.45] text-ink-3">{{ scopeHint }}</span>
      <span
        v-if="onlyMonth"
        class="m-0 text-13 leading-[1.45] text-ink-3"
        >{{
          t(
            onlyMonth === 'amountSplit'
              ? 'budget.adjust.onlyMonthAmount'
              : 'budget.adjust.onlyMonthNoPhase',
          )
        }}
        <OpenLink
          v-if="onlyMonth === 'noPhase'"
          to="/flow"
          :name="t('mf.title')"
          @click="emit('close')"
      /></span>
    </div>
    <Field
      class="gap-2!"
      v-slot="{ id, hid }"
      :label="t('budget.adjust.reason')"
      opt
      :hint="scope === 'phase' ? t('fd.adjust.reasonOff') : undefined"
    >
      <TextArea
        :id="id"
        v-model="reason"
        :placeholder="t('budget.adjust.reasonPh')"
        :describedby="hid"
        :disabled="scope === 'phase'"
        data-testid="total-reason"
      />
    </Field>
    <div
      class="fld flex min-w-0 flex-col gap-2"
      data-testid="adjust-preview"
    >
      <ResultBox
        :label="restName"
        :value="`${signed(preview.before)} → ${signed(preview.after)}`"
        :color="preview.after < 0 ? 'text-warn-ink' : undefined"
        :hint="preview.after < 0 ? t('budget.total.short') : undefined"
      />
      <template v-if="itemRows.length">
        <span
          data-testid="field-label"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t(amountSplit ? 'budget.total.amountSpread' : 'budget.total.redo') }}</span
        >
        <SumLine
          v-for="r in itemRows"
          :key="r.account.id"
          :name="r.account.name"
          :sub="amountSplit ? undefined : `${pctOf(r.account.ratio ?? 0)}%`"
          :value="wonText(r.amount)"
        />
        <SumLine
          :name="t('budget.adjust.itemsSum', { cat })"
          :value="wonText(itemSum)"
        />
      </template>
      <span
        v-else-if="group && amountSplit"
        class="m-0 text-13 leading-[1.45] text-ink-3"
        >{{ t('budget.total.amountKeep', { cat }) }}</span
      >
    </div>
    <DangerBox
      v-if="existing"
      :title="t('budget.adjust.revert')"
      :text="t('budget.adjust.revertText', { amount: wonText(start.base) })"
    >
      <Button
        sm
        kind="bad"
        icon="undo"
        :disabled="busy"
        data-testid="total-revert"
        @click="revert"
        >{{ t('budget.adjust.revert') }}</Button
      >
    </DangerBox>
    <Note
      v-if="error"
      warn
      role="alert"
      >{{ error }}</Note
    >
    <template #foot>
      <span class="grow text-13 text-ink-3">{{ t('budget.v.saveNow') }}</span>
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
        data-testid="total-save"
        @click="save"
        >{{ t('common.save') }}</Button
      >
    </template>
  </Dialog>
</template>
