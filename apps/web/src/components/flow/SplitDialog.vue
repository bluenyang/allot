<script setup lang="ts">
import { pctOf } from '@allot/core/budget-page'
import { splitRemainder } from '@allot/core/calc'
import type { RemainderSplit } from '@allot/core/data/types'
// 여유 나누기 (spec 019 S-12, rc2-15c; 0.1.10 rebuild in the kit's large dialog, a port of the old 돈의 흐름 split list):
// the user's split items of the left over — name, code, ratio % and the amount (`splitRemainder` of `remainder`), each
// with a visible pencil; the warning when the ratios do not sum to 100%; the note; '+ 여유 분배 추가'. The item editor is
// a second dialog: name, code, ratio % with decimals. The stored ratio is kept as it is unless the ratio field's text was
// edited (the field shows it rounded to 0.01%). Saved through useEditor; the API decides what is valid.
import { computed, ref } from 'vue'

import { t } from '../../i18n'
import { fmtMoney } from '../../lib/display'
import { store } from '../../lib/store'
import { useEditor } from '../../lib/useEditor'
import Button from '../ui/Button.vue'
import DangerBox from '../ui/DangerBox.vue'
import DataTable from '../ui/DataTable.vue'
import Dialog from '../ui/Dialog.vue'
import Field from '../ui/Field.vue'
import HelpButton from '../ui/HelpButton.vue'
import IconButton from '../ui/IconButton.vue'
import MoneyInput from '../ui/MoneyInput.vue'
import Note from '../ui/Note.vue'
import TextInput from '../ui/TextInput.vue'

/** the month's left over the items share */
const props = defineProps<{ remainder: number }>()
const emit = defineEmits<{ close: [] }>()

const remainderTarget = computed(() => store.targets.find((x) => x.kind === 'remainder') ?? null)
const title = computed(() =>
  remainderTarget.value
    ? t('payroll.splitOf', { name: remainderTarget.value.name })
    : t('payroll.splitFallback'),
)
// the split is the user's setting: it applies with or without a 여유 전부 target (rc2-15c, review rc2-r10 F-1)
const split = computed(() => splitRemainder(props.remainder, store.remainderSplit))
const ratioSum = computed(() =>
  Math.round(store.remainderSplit.reduce((a, x) => a + x.ratio, 0) * 100),
)
const COLS = computed(
  () =>
    [
      { key: 'name', label: t('payroll.item'), strong: true },
      { key: 'code', label: t('payroll.code') },
      { key: 'ratio', label: t('payroll.ratio'), right: true },
      { key: 'amount', label: t('payroll.colAmount'), right: true },
      { key: 'edit', label: t('kit.edit'), right: true },
    ] as const,
)
const rows = computed(() =>
  store.remainderSplit.map((s) => ({
    id: s.id,
    name: s.name,
    code: s.code,
    ratio: `${pctOf(s.ratio)}%`,
    amount: fmtMoney(split.value.find((x) => x.id === s.id)?.amount ?? 0),
    edit: '',
  })),
)

// ---------- the item editor ----------
const ed = useEditor(
  'remainderSplit',
  (): RemainderSplit => ({ id: '', name: '', code: '', ratio: 0 }),
  (x) =>
    !x.name.trim()
      ? t('payroll.needItemName')
      : x.ratio < 0 || x.ratio > 1
        ? t('payroll.ratioRange')
        : null,
)
const item = ed.item
/** The ratio field in percent; kept apart so a half-typed value is not rewritten while typing. */
const pct = ref<number | null>(0)
/** The percent the field showed when it opened: the stored ratio stays as it is unless this is edited. */
let pctShown: number | null = 0
function open(id?: string) {
  ed.open(store.remainderSplit.find((x) => x.id === id))
  pct.value = pctShown = Math.round((item.value?.ratio ?? 0) * 10_000) / 100
}
async function save() {
  // an emptied field means 0, as the number field did
  if (item.value && pct.value !== pctShown) item.value.ratio = (Number(pct.value) || 0) / 100
  await ed.save()
}
const askDel = ref(false)
const delName = ref('')
function ask() {
  delName.value = item.value?.name ?? ''
  askDel.value = true
}
async function confirmDelete() {
  askDel.value = false
  await ed.remove()
}
</script>

<template>
  <Dialog
    :title="title"
    :hint="t('fd.split.lead')"
    @close="emit('close')"
  >
    <DataTable
      v-if="rows.length"
      :columns="COLS"
      :rows="rows"
      row-key="id"
      data-testid="split-table"
    >
      <template #cell="{ row, col }">
        <span
          v-if="col === 'code'"
          class="text-13 text-ink-3"
          >{{ row.code }}</span
        >
        <IconButton
          v-else-if="col === 'edit'"
          icon="pencil"
          sm
          :label="t('common.editLabel', { name: row.name })"
          @click="open(row.id)"
        />
        <template v-else>{{ row[col] }}</template>
      </template>
    </DataTable>
    <Note v-else>{{ t('payroll.splitEmpty') }}</Note>
    <Note
      v-if="rows.length && ratioSum !== 100"
      warn
      data-testid="split-sum"
      >{{ t('payroll.ratioSum', { n: ratioSum }) }}</Note
    >
    <span class="flex flex-wrap items-center gap-1.5! gap-2.5"
      ><Button
        sm
        data-testid="split-add"
        @click="open()"
        >{{ t('payroll.addSplitBtn') }}</Button
      ><HelpButton :text="t('payroll.splitNote')"
    /></span>
    <template #foot>
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="emit('close')"
        >{{ t('common.close') }}</Button
      >
    </template>
  </Dialog>

  <Dialog
    v-if="item"
    :title="item.id ? t('payroll.editSplit') : t('payroll.addSplit')"
    :width="520"
    @close="ed.close"
  >
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('payroll.item')"
      req
      ><TextInput
        :id="id"
        v-model="item.name"
        autocomplete="off"
        data-testid="rs-name"
    /></Field>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('payroll.code')"
      ><TextInput
        :id="id"
        v-model="item.code"
        autocomplete="off"
        mono
        data-testid="rs-code"
    /></Field>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('payroll.ratioPct')"
      ><MoneyInput
        :id="id"
        v-model="pct"
        decimal
        prefix=""
        suffix="%"
        data-testid="rs-ratio"
    /></Field>
    <DangerBox
      v-if="item.id"
      :title="t('fd.split.delHead')"
      :text="t('fd.split.delText')"
    >
      <Button
        sm
        kind="bad"
        icon="trash"
        @click="ask"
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
        @click="save"
        >{{ t('common.save') }}</Button
      >
    </template>
  </Dialog>

  <Dialog
    v-if="askDel && item"
    :title="t('common.deleteAsk', { name: delName })"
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
