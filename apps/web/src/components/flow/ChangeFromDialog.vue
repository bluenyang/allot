<script setup lang="ts">
import { addYm, phaseNumbers, ymLabel } from '@allot/core/calc'
import type { AllocationKind } from '@allot/core/data/types'
// 보내는 통장 바꾸기 (spec 019 S-16, S-30; rc2-7b; 0.1.10 rebuild in the kit's large dialog): the account a fixed target or a
// regular transfer is sent from. The new sending account (a drawn select), then what the change does, said before it is
// made — the plan lines of `targetToTransfers` / `transferToTarget` (src/lib/send-change.ts) — and its changes as one
// change set (`saveBatch`, one undo); a transfer moved to another account changes only its sending account. When it
// cannot be made the reason is said instead. Nothing before the month looked at moves; a past month is said in the foot.
import { computed, ref } from 'vue'

import { t } from '../../i18n'
import { fmtMoney } from '../../lib/display'
import { accName } from '../../lib/flow-look'
import { startsInPast } from '../../lib/month'
import { targetToTransfers, transferToTarget } from '../../lib/send-change'
import { saveBatch, saveItem, store } from '../../lib/store'
import Button from '../ui/Button.vue'
import Dialog from '../ui/Dialog.vue'
import Dropdown from '../ui/Dropdown.vue'
import Field from '../ui/Field.vue'
import Note from '../ui/Note.vue'

const props = defineProps<{
  kind: 'target' | 'transfer'
  id: string
  ym: string
  payName: string
}>()
const emit = defineEmits<{ close: []; done: [] }>()

const payAcc = computed(() =>
  store.accounts.some((a) => a.id === store.settings.payAccountId)
    ? store.settings.payAccountId!
    : null,
)
const numbers = computed(() => phaseNumbers(store.phases))
const to = ref('')
const error = ref('')
const busy = ref(false)
const target = computed(() =>
  props.kind === 'target' ? (store.targets.find((x) => x.id === props.id) ?? null) : null,
)
const transfer = computed(() =>
  props.kind === 'transfer' ? (store.transfers.find((x) => x.id === props.id) ?? null) : null,
)
const name = computed(() => target.value?.name ?? transfer.value?.name ?? '')
const opts = computed(() => {
  const pick = ['', t('flow.send.pick')] as const
  const tg = target.value
  if (tg)
    return [
      pick,
      ...store.accounts
        .filter((a) => a.id !== tg.accountId && a.id !== payAcc.value)
        .map((a) => [a.id, a.name] as const),
    ]
  const x = transfer.value
  if (!x) return [pick]
  // S-30: a transfer into the pay account cannot be sent by the pay account (no money into the account it comes from)
  const fromPay = x.toAccountId !== payAcc.value ? [['pay', props.payName] as const] : []
  return [
    pick,
    ...fromPay,
    ...store.accounts
      .filter((a) => a.id !== x.toAccountId && a.id !== payAcc.value)
      .map((a) => [a.id, a.name] as const),
  ]
})
const labelOfKind = (k: AllocationKind) => (k === 'fixed' || k === 'remainder' ? 'other' : k)
/** A line of the plan: plain text, or one regular transfer made (a run of months with one amount). */
interface PlanLine {
  text: string
  run?: true
}
/**
 * What the change does, said before it is made, and the changes themselves (one change set): nothing before the month
 * looked at moves, and every amount from it on is kept (rc2-7b). `why` when it cannot.
 */
const plan = computed((): { lines: PlanLine[]; why?: string; run?: () => Promise<unknown> } => {
  const pick = to.value
  const tg = target.value
  const m = ymLabel(props.ym)
  const why = (k: string) =>
    k === 'notFixed'
      ? t('flow.change.notFixed', { kind: tg ? t(`flow.label.${labelOfKind(tg.kind)}`) : '' })
      : k === 'noAccount'
        ? t('flow.unlinkedText')
        : t(`flow.change.${k}` as 'flow.change.same', { ym: m })
  if (tg) {
    // the reasons that do not depend on the account picked are said at once
    const probe = targetToTransfers(store, tg, pick || '-', props.ym)
    if (probe.why) return { lines: [], why: why(probe.why) }
    if (!pick) return { lines: [] }
    const runs = probe.runs!
    return {
      lines: [
        { text: t('flow.change.fromMonth', { ym: m }) },
        {
          text: t('flow.change.toTransfer', {
            n: runs.length,
            from: accName(pick),
            to: accName(tg.accountId),
            day: store.settings.transferDay,
          }),
        },
        ...runs.map((r): PlanLine => ({
          run: true,
          text: r.stopYm
            ? t('flow.change.run', {
                from: ymLabel(r.fromYm),
                to: ymLabel(addYm(r.stopYm, -1)),
                amount: fmtMoney(r.amount),
              })
            : t('flow.change.runOpen', { from: ymLabel(r.fromYm), amount: fmtMoney(r.amount) }),
        })),
        {
          text: t(probe.old === 'goes' ? 'flow.change.targetGoes' : 'flow.change.targetStops', {
            name: tg.name,
            ym: m,
          }),
        },
        { text: t('flow.change.restUp', { from: accName(pick) }) },
        { text: t('flow.change.undoNote') },
      ],
      run: () => saveBatch(probe.ops),
    }
  }
  const x = transfer.value
  if (!x || !pick) return { lines: [] }
  if (pick === x.fromAccountId) return { lines: [], why: why('same') }
  if (pick !== 'pay')
    return {
      lines: [
        { text: t('flow.change.moveTransfer', { name: x.name, from: accName(pick) }) },
        { text: t('flow.change.undoNote') },
      ],
      run: () => saveItem('transfers', { ...x, fromAccountId: pick }),
    }
  const p = transferToTarget(store, x, props.ym)
  if (p.why) return { lines: [], why: why(p.why) }
  return {
    lines: [
      { text: t('flow.change.fromMonth', { ym: ymLabel(p.fromYm!) }) },
      {
        text: t('flow.change.toTarget', {
          pay: props.payName,
          name: x.name,
          amount: fmtMoney(x.amount),
          day: store.settings.transferDay,
          phases: p.phases!.map((ph) => `${numbers.value[ph.id] ?? 0}`).join(', '),
          until: p.stopYm ? t('flow.change.until', { ym: ymLabel(p.stopYm) }) : '',
        }),
      },
      {
        text: t(p.old === 'goes' ? 'flow.change.transferGoes' : 'flow.change.transferStops', {
          ym: ymLabel(p.fromYm!),
        }),
      },
      { text: t('flow.change.restDown', { amount: fmtMoney(x.amount) }) },
      { text: t('flow.change.undoNote') },
    ],
    run: () => saveBatch(p.ops),
  }
})
async function save() {
  const run = plan.value.run
  if (!run) {
    error.value = plan.value.why ?? t('flow.send.pick')
    return
  }
  busy.value = true
  error.value = ''
  try {
    await run()
    emit('done')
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
    :title="t('flow.change.title', { name })"
    :width="680"
    data-testid="change-dialog"
    @close="emit('close')"
  >
    <Field
      class="gap-2!"
      v-slot="{ id, lid }"
      :label="t('flow.change.newFrom')"
      req
      as-button
    >
      <Dropdown
        :id="id"
        v-model="to"
        :options="opts"
        :title="t('flow.change.newFrom')"
        full
        :labelledby="lid"
        data-testid="ch-from"
      />
    </Field>
    <div
      v-if="plan.lines.length"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
      data-testid="change-plan"
    >
      <span
        v-for="(l, i) in plan.lines"
        :key="i"
        :class="[
          l.run ? 'tabular-nums' : 'm-0 text-13 leading-[1.45] text-ink-3',
          l.run ? undefined : 'text-label',
        ]"
        :style="l.run ? { paddingLeft: '16px', fontWeight: 600 } : undefined"
        :data-run="l.run ? '' : undefined"
        >{{ l.text }}</span
      >
    </div>
    <Note
      v-else-if="plan.why"
      warn
      data-testid="change-why"
      >{{ plan.why }}</Note
    >
    <Note
      v-if="error && error !== plan.why"
      warn
      role="alert"
      >{{ error }}</Note
    >
    <template #foot>
      <span
        class="min-w-0 grow text-13 font-semibold text-ink-3 text-warn-ink!"
        role="status"
        data-testid="past-warn"
        >{{ startsInPast(ym) ? t('flow.pastWarn') : '' }}</span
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
        >{{ t('flow.change.save') }}</Button
      >
    </template>
  </Dialog>
</template>
