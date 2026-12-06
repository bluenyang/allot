<script setup lang="ts">
import { modeOf, monthMoney, phaseAt, sendKind, splitOf, ymLabel } from '@allot/core/calc'
import type { AllocationKind, BudgetGroup, Phase } from '@allot/core/data/types'
// 구간 추가·수정 (spec 010–019, S-17; 0.1.10 rebuild in the kit's large dialog, a port of the old 돈의 흐름 phase editor):
// name*, memo, the start month, the end month (empty = no end, null), the amounts of the targets shown — a 고정 target of
// a sending label and the Savings / Investment total split by ratio — two to a row (an emptied field means 0, as the
// number field did), '+ 이 구간에 넣기 · n' with the other targets as chips (each still takes and keeps its amount the same
// way once shown), the Savings / Investment targets split by amount (their items' sum) with a link to their menu, and a
// preview of the first month's bar with only this phase. The stored phase `label` is never shown and is sent back as it
// was; the phase number is automatic. Saved through useEditor; the API decides what is valid and its message is shown.
import { computed, ref, watch } from 'vue'

import { t } from '../../i18n'
import { fmtMoney } from '../../lib/display'
import { barName } from '../../lib/flow-look'
import { homeBar, homeFigures } from '../../lib/home'
import { thisYm } from '../../lib/month'
import { store } from '../../lib/store'
import { useEditor } from '../../lib/useEditor'
import Button from '../ui/Button.vue'
import DangerBox from '../ui/DangerBox.vue'
import Dialog from '../ui/Dialog.vue'
import Field from '../ui/Field.vue'
import Icon from '../ui/Icon.vue'
import MoneyInput from '../ui/MoneyInput.vue'
import MonthPicker from '../ui/MonthPicker.vue'
import Note from '../ui/Note.vue'
import OpenLink from '../ui/OpenLink.vue'
import RatioBar from '../ui/RatioBar.vue'
import TextArea from '../ui/TextArea.vue'
import TextInput from '../ui/TextInput.vue'
import { mark } from '../ui/tone'

const props = defineProps<{
  initial: Phase | null
  /** the month looked at: a new phase starts on it */
  ym: string
  /** a new phase filled in ahead (자금 흐름's 고치기 › 새 구간, spec 022 R-4): its start and amounts, still all editable */
  draft?: { from: string; amounts: Record<string, number> }
}>()
const emit = defineEmits<{ close: [] }>()

const YM = /^\d{4}-(0[1-9]|1[0-2])$/
const ed = useEditor(
  'phases',
  (): Phase => ({ id: '', label: '', name: '', from: props.ym, to: null, amounts: {}, note: '' }),
  (p) => {
    // An emptied amount field means 0, as the number field did.
    for (const k of Object.keys(p.amounts)) if (typeof p.amounts[k] !== 'number') p.amounts[k] = 0
    return !p.name.trim()
      ? t('payroll.needPhaseName')
      : !YM.test(p.from)
        ? t('payroll.needStart')
        : p.to !== null && (!YM.test(p.to) || p.to < p.from)
          ? t('payroll.endAfterStart')
          : null
  },
)
const edit = ed.item
ed.open(props.initial ?? undefined)
if (edit.value && !props.initial && props.draft) {
  edit.value.from = props.draft.from
  edit.value.amounts = { ...props.draft.amounts }
}
watch(edit, (v) => {
  if (!v) emit('close')
})
const isNew = !props.initial
const title = props.initial ? t('payroll.editPhase') : t('payroll.addPhase')
const now = thisYm()

const note = computed({
  get: () => edit.value!.note ?? '',
  set: (v: string) => {
    edit.value!.note = v
  },
})
// the month field gives '' for "no end"; the API wants null (the start month: '' is sent as typed and the check answers)
const to = computed({
  get: () => edit.value!.to ?? '',
  set: (v: string) => {
    edit.value!.to = v || null
  },
})

// ---------- the amounts ----------
const isGroup = (k: AllocationKind): k is BudgetGroup => k === 'saving' || k === 'invest'
// a target in the 고정 mode takes a phase amount, whatever its label (S-25, S-26); one in the 나가는 만큼 mode has none to set
const amountTargets = computed(() =>
  store.targets.filter(
    (x) =>
      (sendKind(x) && modeOf(x) === 'amount') ||
      (isGroup(x.kind) && splitOf(x.kind, store.settings) === 'ratio'),
  ),
)
const itemSumTargets = computed(() =>
  store.targets.filter((x) => isGroup(x.kind) && splitOf(x.kind, store.settings) === 'amount'),
)
const amountOf = (id: string) => (edit.value!.amounts[id] ?? 0) as number | null
// an emptied field holds null until the save, which makes it 0 (the validate step above)
const setAmount = (id: string, v: number | null) => {
  edit.value!.amounts[id] = v as number
}

// S-17: the editor opens the targets with an amount in that phase (a new phase: in the phase of the month looked at);
// the others wait behind '+ 이 구간에 넣기'
const base: Pick<Phase, 'amounts'> | null =
  props.initial ??
  (props.draft ? { amounts: props.draft.amounts } : phaseAt(store.phases, props.ym))
const shownIds = ref<Set<string>>(
  new Set(amountTargets.value.filter((tg) => (base?.amounts[tg.id] ?? 0) !== 0).map((tg) => tg.id)),
)
const addOpen = ref(false)
const shown = computed(() => amountTargets.value.filter((tg) => shownIds.value.has(tg.id)))
const hidden = computed(() => amountTargets.value.filter((tg) => !shownIds.value.has(tg.id)))
function showTarget(id: string) {
  shownIds.value = new Set([...shownIds.value, id])
  if (!hidden.value.length) addOpen.value = false
}

const MENUS: Record<BudgetGroup, { key: 'payroll.menuSaving' | 'payroll.menuInvest'; to: string }> =
  {
    saving: { key: 'payroll.menuSaving', to: '/saving' },
    invest: { key: 'payroll.menuInvest', to: '/invest' },
  }
const menuOf = (k: AllocationKind) =>
  isGroup(k) ? { label: t(MENUS[k].key), to: MENUS[k].to } : null

// ---------- the preview of the first month ----------
// The same month's spendings as the real distribution: the preview differs only by the draft phase (the only phase).
// The bar is in the four amounts' colours (보냄 · 빠짐 · 여유, as on 현황), the labels inside 보냄 in its tooltip.
const preview = computed(() => {
  const p = edit.value
  if (!p) return null
  const ymP = YM.test(p.from) ? p.from : now
  const draft: Phase = {
    ...p,
    from: '0000-01',
    to: null,
    amounts: Object.fromEntries(Object.entries(p.amounts).map(([k, v]) => [k, Number(v) || 0])),
  }
  const m = monthMoney({ ...store, phases: [draft] }, ymP)
  const f = homeFigures(m)
  const tip = homeBar(m)
    .filter((x) => x.key !== 'spend' && x.key !== 'rest')
    .map((x) => `${barName(x.key)} ${fmtMoney(x.value)}`)
    .join('\n')
  const parts = [
    { label: t('dashboard.home.kpi.send'), value: f.send, color: mark('out'), tip },
    { label: t('dashboard.home.kpi.out'), value: f.out, color: mark('spend') },
    { label: t('dashboard.home.kpi.rest'), value: Math.max(f.rest, 0), color: mark('rest') },
  ].filter((x) => x.value > 0)
  const d = m.dist
  const rt = store.targets.find((x) => x.kind === 'remainder')
  const line = rt
    ? `${rt.name} ${fmtMoney(d.remainder)}`
    : `${d.remainder < 0 ? t('payroll.leftoverShort') : t('payroll.leftoverName')} ${fmtMoney(Math.abs(d.remainder))}`
  return { ym: ymP, parts, line }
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
    @close="ed.close"
  >
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('payroll.name')"
      req
      ><TextInput
        :id="id"
        v-model="edit.name"
        autocomplete="off"
        :placeholder="t('payroll.phaseNamePh')"
        data-testid="ph-name"
    /></Field>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('payroll.note')"
      opt
      ><TextArea
        :id="id"
        v-model="note"
        data-testid="ph-note"
    /></Field>
    <div
      class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[repeat(2,_minmax(0,_1fr))]"
    >
      <Field
        class="gap-2!"
        :label="t('payroll.startMonth')"
        req
        as-button
        ><MonthPicker
          v-model="edit.from"
          :now="now"
          field
          clearable
          :group="t('payroll.startMonth')"
          data-testid="ph-from"
      /></Field>
      <Field
        class="gap-2!"
        :label="t('payroll.endMonth')"
        as-button
        ><MonthPicker
          v-model="to"
          :now="now"
          field
          clearable
          :placeholder="t('common.noMonth')"
          :group="t('payroll.endMonth')"
          data-testid="ph-to"
      /></Field>
    </div>
    <div
      data-testid="field"
      v-if="amountTargets.length || itemSumTargets.length"
      class="fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('fd.phase.amounts') }}</span
      >
      <!-- two to a row on a PC -->
      <div
        v-if="shown.length"
        class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]"
      >
        <Field
          class="gap-2!"
          v-for="tg in shown"
          :key="tg.id"
          v-slot="{ id }"
          :label="tg.kind === 'fixed' ? tg.name : t('payroll.phaseTotal', { name: tg.name })"
        >
          <MoneyInput
            :id="id"
            :model-value="amountOf(tg.id)"
            :data-testid="`ph-amt-${tg.id}`"
            @update:model-value="setAmount(tg.id, $event)"
          />
        </Field>
      </div>
      <div
        v-if="hidden.length"
        class="fld flex min-w-0 flex-col gap-2"
        data-testid="phase-add"
      >
        <Button
          sm
          icon="plus"
          class="self-start! [justify-self:start]!"
          :aria-expanded="addOpen ? 'true' : 'false'"
          @click="addOpen = !addOpen"
          >{{ t('flow.phaseAdd') }} · {{ hidden.length }}</Button
        >
        <div
          v-if="addOpen"
          class="flex flex-wrap gap-1.5"
          role="group"
          :aria-label="t('flow.phaseAddLabel')"
        >
          <button
            v-for="tg in hidden"
            :key="tg.id"
            class="inline-flex h-9.5 items-center gap-1.5 rounded-[16px] border border-line-2 bg-card px-3.5 py-0 text-14 font-medium text-label hover:border-brand hover:text-brand"
            type="button"
            @click="showTarget(tg.id)"
          >
            <Icon name="plus" />{{ tg.name }}
          </button>
        </div>
      </div>
      <div
        data-testid="field"
        v-for="tg in itemSumTargets"
        :key="tg.id"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          class="m-0 block text-13 font-semibold text-label"
          >{{ tg.name }}</span
        >
        <span class="flex flex-wrap items-center gap-2! gap-2.5"
          ><span class="m-0 text-13 leading-[1.45] text-ink-3">{{ t('payroll.phaseItemSum') }}</span
          ><OpenLink
            :to="menuOf(tg.kind)!.to"
            :name="menuOf(tg.kind)!.label"
        /></span>
      </div>
    </div>
    <div
      v-if="preview"
      class="fld flex min-w-0 flex-col gap-2"
      data-testid="phase-preview"
    >
      <span
        data-testid="field-label"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('payroll.phasePreview', { ym: ymLabel(preview.ym) }) }}</span
      >
      <RatioBar
        :parts="preview.parts"
        :label="t('payroll.phasePreview', { ym: ymLabel(preview.ym) })"
      />
      <span class="m-0 text-13 leading-[1.45] text-ink-3">{{ preview.line }}</span>
    </div>
    <DangerBox
      v-if="!isNew"
      :title="t('fd.phase.delHead')"
      :text="t('fd.phase.delText')"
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
