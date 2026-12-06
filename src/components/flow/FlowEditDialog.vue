<script setup lang="ts">
import {
  adjustable,
  adjustOf,
  adjustPreview,
  adjustStart,
  phaseScope,
  withTotal,
} from '@allot/core/budget-page'
import { addYm, modeOf, phaseNumbers, sendKind, splitOf, ymLabel } from '@allot/core/calc'
// 분배 고치기 (spec 022 R-4, the design's "{name} 고치기" with 적용 범위): one target of the pay split, its amount and where
// the change goes — 이 달만 (a month adjustment of that month, `month-adjusts`, with its reason, as AdjustDialog), 이 구간
// (the amount of that month's phase, every other field of the phase as it was; the month's adjustment, which would hide
// it, goes), 새 구간 (the phase editor opens on a new phase from the next month, filled with this phase's amounts and the
// new one, everything still editable there). The date is the split's day (settings), shown only. The left over before →
// after for 이 달만 / 이 구간 (adjustPreview). Saved at once: the note says from when it counts. A target whose amount is
// not a phase amount (나가는 만큼, a Savings / Investment total split by amount) has no 이 구간 / 새 구간, as AdjustDialog.
import { computed, ref, watch } from 'vue'

import { t, type MessageKey } from '../../i18n'
import { wonText } from '../../lib/format'
import { monthDatesOf } from '../../lib/month'
import { deleteItem, saveItem, sessionScope, store } from '../../lib/store'
import Button from '../ui/Button.vue'
import ChoiceCards from '../ui/ChoiceCards.vue'
import Dialog from '../ui/Dialog.vue'
import Dropdown from '../ui/Dropdown.vue'
import Field from '../ui/Field.vue'
import Icon from '../ui/Icon.vue'
import MoneyInput from '../ui/MoneyInput.vue'
import Note from '../ui/Note.vue'
import ReadValue from '../ui/ReadValue.vue'
import ResultBox from '../ui/ResultBox.vue'
import TextArea from '../ui/TextArea.vue'

type Scope = 'month' | 'phase' | 'new'
const props = defineProps<{
  ym: string
  /** the take-home the screen shows */ pay: number
  targetId?: string | null
}>()
const emit = defineEmits<{
  close: []
  newPhase: [draft: { from: string; amounts: Record<string, number> }]
  editTarget: [id: string]
}>()

const targets = computed(() => store.targets.filter((x) => adjustable(x.kind)))
const options = computed(() => targets.value.map((x) => [x.id, x.name] as const))
const tid = ref<string>(
  props.targetId && targets.value.some((x) => x.id === props.targetId)
    ? props.targetId
    : (targets.value[0]?.id ?? ''),
)
const target = computed(() => targets.value.find((x) => x.id === tid.value) ?? null)

const ps = computed(() =>
  target.value ? phaseScope(target.value, store, props.ym) : { reason: 'noPhase' as const },
)
const phase = computed(() => ('phase' in ps.value ? ps.value.phase : null))
const phaseNo = computed(() =>
  phase.value ? (phaseNumbers(store.phases)[phase.value.id] ?? 0) : 0,
)
/** a phase amount is what this target sends: 고정, or a Savings / Investment total split by ratio */
const isGroup = (k: string) => k === 'saving' || k === 'invest'
const amountTarget = computed(
  () =>
    !!target.value &&
    ((sendKind(target.value) && modeOf(target.value) === 'amount') ||
      (isGroup(target.value.kind) &&
        splitOf(target.value.kind as 'saving' | 'invest', store.settings) === 'ratio')),
)
const existing = computed(() =>
  target.value ? adjustOf(store.monthAdjusts, props.ym, target.value.id) : undefined,
)
const start = computed(() =>
  target.value
    ? adjustStart(store, props.ym, target.value, props.pay)
    : { base: 0, current: 0, total: false },
)

const scope = ref<Scope>('month')
const draft = ref<number | null>(start.value.current)
const reason = ref(existing.value?.reason ?? '')
watch(tid, () => {
  draft.value = start.value.current
  reason.value = existing.value?.reason ?? ''
  if ((scope.value === 'phase' && !phase.value) || (scope.value === 'new' && !amountTarget.value))
    scope.value = 'month'
})
const value = computed(() => (typeof draft.value === 'number' ? draft.value : 0))
const next = computed(() => addYm(props.ym, 1))
const range = computed(() =>
  phase.value
    ? `${ymLabel(phase.value.from)} ~ ${phase.value.to ? ymLabel(phase.value.to) : t('flow.ongoing')}`
    : '',
)
const scopes = computed(() => [
  { id: 'month' as Scope, label: t('mf.edit.month'), desc: ymLabel(props.ym) },
  {
    id: 'phase' as Scope,
    label: t('mf.edit.phase'),
    desc: phase.value ? range.value : t('mf.edit.noPhase'),
    off: !phase.value,
  },
  {
    id: 'new' as Scope,
    label: t('mf.edit.new'),
    desc: amountTarget.value
      ? t('mf.edit.from', { ym: ymLabel(next.value) })
      : t('mf.edit.noAmount'),
    off: !amountTarget.value,
  },
])
const preview = computed(() =>
  target.value && scope.value !== 'new'
    ? adjustPreview(store, props.ym, target.value.id, value.value, scope.value, props.pay)
    : null,
)
const signed = (x: number) => (x < 0 ? `−${wonText(-x)}` : wonText(x))
const restName = computed(() => {
  const r = store.targets.find((x) => x.kind === 'remainder')
  return r ? t('budget.total.restOf', { name: r.name }) : t('budget.total.rest')
})
const day = computed(() => Number(monthDatesOf(props.ym).transfer.date.slice(8)))
const when = computed(() =>
  scope.value === 'month'
    ? t('mf.edit.whenMonth', { ym: ymLabel(props.ym) })
    : scope.value === 'phase'
      ? t('mf.edit.whenPhase', { n: phaseNo.value, range: range.value })
      : t('mf.edit.whenNew', { ym: ymLabel(next.value) }),
)
const title = computed(() =>
  target.value ? t('mf.edit.title', { name: target.value.name }) : t('mf.edit.titleNone'),
)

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
  const tg = target.value
  if (!tg) return
  const amount = value.value
  if (scope.value === 'new') {
    emit('newPhase', {
      from: next.value,
      amounts: { ...phase.value?.amounts, [tg.id]: amount },
    })
    return
  }
  void run(async () => {
    if (scope.value === 'month') {
      await saveItem('monthAdjusts', {
        id: existing.value?.id ?? '',
        ym: props.ym,
        targetId: tg.id,
        amount,
        reason: reason.value,
      })
      return
    }
    const p = phase.value
    if (!p) return
    const s = sessionScope()
    const old = existing.value
    await saveItem(
      'phases',
      withTotal(store.phases, p.id, tg.id, amount).find((x) => x.id === p.id)!,
    )
    if (old && s.alive()) await deleteItem('monthAdjusts', old.id)
  })
}
</script>

<template>
  <Dialog
    :title="title"
    :hint="t('mf.edit.hint', { ym: ymLabel(ym) })"
    @close="emit('close')"
  >
    <template v-if="target">
      <Field
        class="gap-2!"
        v-slot="{ id, lid }"
        :label="t('mf.edit.target')"
        as-button
      >
        <Dropdown
          :id="id"
          v-model="tid"
          :options="options"
          :title="t('mf.edit.target')"
          full
          :labelledby="lid"
          data-testid="fe-target"
        />
      </Field>
      <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
        <Field
          class="gap-2!"
          v-slot="{ id }"
          :label="
            start.total
              ? t('budget.adjust.amountTotal', {
                  cat: t(`budget.${target.kind as 'saving' | 'invest'}.cat` as MessageKey),
                })
              : t('budget.adjust.amount')
          "
          req
          :hint="
            existing
              ? t('budget.adjust.nowAdjusted', {
                  ym: ymLabel(ym),
                  amount: wonText(existing.amount),
                })
              : t('mf.edit.base', { amount: wonText(start.base) })
          "
        >
          <MoneyInput
            :id="id"
            v-model="draft"
            data-testid="fe-amount"
          />
        </Field>
        <Field
          class="gap-2!"
          :label="t('mf.edit.date')"
          as-button
          :hint="t('mf.edit.dateHint')"
        >
          <ReadValue><span class="tabular-nums">{{ t('mf.edit.dateV', { day }) }}</span></ReadValue>
        </Field>
      </div>
      <div
        data-testid="field"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="fe-scope-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('mf.edit.scope') }}</span
        >
        <ChoiceCards
          v-model="scope"
          :items="scopes"
          labelledby="fe-scope-l"
          :cols="3"
          data-testid="fe-scope"
        />
      </div>
      <Field
        class="gap-2!"
        v-slot="{ id, hid }"
        :label="t('budget.adjust.reason')"
        opt
        :hint="scope !== 'month' ? t('fd.adjust.reasonOff') : undefined"
      >
        <TextArea
          :id="id"
          v-model="reason"
          :placeholder="t('budget.adjust.reasonPh')"
          :describedby="hid"
          :disabled="scope !== 'month'"
          data-testid="fe-reason"
        />
      </Field>
      <ResultBox
        v-if="preview"
        :label="restName"
        :value="`${signed(preview.before)} → ${signed(preview.after)}`"
        :color="preview.after < 0 ? 'text-warn-ink' : undefined"
        :hint="preview.after < 0 ? t('budget.total.short') : undefined"
        data-testid="fe-preview"
      />
      <div
        class="flex items-start gap-2.5 rounded-[10px] bg-soft p-3 text-13 leading-[1.5] text-ink-3"
        role="note"
        data-testid="fe-when"
      >
        <Icon
          class="mt-0.25 text-ink-3"
          name="clock"
          :size="16"
        /><span>{{ when }}</span>
      </div>
    </template>
    <Note v-else>{{ t('mf.edit.none') }}</Note>
    <Note
      v-if="error"
      warn
      role="alert"
      >{{ error }}</Note
    >
    <template #foot>
      <Button
        v-if="target"
        sm
        kind="ghost"
        icon="pencil"
        data-testid="fe-edit-target"
        @click="emit('editTarget', target.id)"
        >{{ t('mf.edit.editTarget') }}</Button
      >
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="emit('close')"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        v-if="target"
        sm
        kind="pri"
        :disabled="busy"
        data-testid="fe-save"
        @click="save"
        >{{ scope === 'new' ? t('common.next') : t('common.save') }}</Button
      >
    </template>
  </Dialog>
</template>
