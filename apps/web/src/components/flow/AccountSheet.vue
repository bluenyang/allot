<script setup lang="ts">
import { ymLabel } from '@allot/core/calc'
import type { AccountTransfer } from '@allot/core/data/types'
import { nextTick, ref, watch } from 'vue'

// 통장 보기 (spec 013 S-5…S-8, spec 019 S-8; 0.1.10 rebuild in the kit's large dialog): the account's bank line, role and
// the targets it receives, the stopped note, the buffer gauge, the balance records (date, balance, money put in at once,
// memo; added, changed and deleted through the API in a dialog of their own), the regular transfers in and out of the
// account (a new one is the page's TransferEditor, `addTransfer`; an existing one opens here), and the next 12 months
// forecast from the last record (projectAccount, holidays by offDays as before) with the goal and yearly-limit lines.
// Editing the account itself is the page's AccountDialog (`edit`). State: features/flow/dialogs/useAccountSheet.ts.
// `openBalance` (spec 029 D-1, `/flow?account=<id>`): open the balance editor for a new record at once, then say so.
import AccountForecast from '../../features/flow/dialogs/components/AccountForecast.vue'
import BalanceDialogs from '../../features/flow/dialogs/components/BalanceDialogs.vue'
import { useAccountSheet } from '../../features/flow/dialogs/useAccountSheet'
import { t } from '../../i18n'
import { fmtMoney } from '../../lib/display'
import Button from '../ui/Button.vue'
import DataTable from '../ui/DataTable.vue'
import Dialog from '../ui/Dialog.vue'
import EmptyState from '../ui/EmptyState.vue'
import IconButton from '../ui/IconButton.vue'
import ListBox from '../ui/ListBox.vue'
import ListRow from '../ui/ListRow.vue'
import Note from '../ui/Note.vue'
import TransferEditor from './TransferEditor.vue'

const props = defineProps<{ accountId: string; openBalance?: boolean }>()
const emit = defineEmits<{
  close: []
  edit: []
  addTransfer: [fromId: string]
  balanceOpened: []
}>()

const {
  acc,
  todayStr,
  balances,
  rows,
  goalYm,
  year,
  limit,
  gauge,
  receives,
  sub,
  xfer,
  xfers,
  balCols,
  balRows,
} = useAccountSheet(props, emit)
const balDlg = ref<InstanceType<typeof BalanceDialogs>>()
const openBal = (id: string) => {
  const b = balances.value.find((x) => x.id === id)
  if (b) balDlg.value?.open(b)
}
watch(
  () => props.openBalance,
  (v) => {
    if (!v) return
    // after the mount: the editor's ref is set then
    void nextTick(() => balDlg.value?.open())
    emit('balanceOpened')
  },
  { immediate: true },
)
</script>

<template>
  <Dialog
    v-if="acc"
    :title="acc.name"
    :hint="sub || undefined"
    :width="720"
    data-testid="account-sheet"
    @close="emit('close')"
  >
    <span
      v-if="receives"
      class="text-13 text-ink-3"
      >{{ t('accounts.editor.receives') }} · {{ receives }}</span
    >
    <Note
      v-if="acc.stopFrom"
      warn
      >{{ t('accounts.editor.stoppedText', { ym: ymLabel(acc.stopFrom) }) }}</Note
    >

    <div
      v-if="gauge && (gauge.buffer > 0 || gauge.used > 0)"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
      data-testid="buffer-gauge"
    >
      <span
        data-testid="field-label"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('accounts.detail.gauge') }}</span
      >
      <span
        class="block h-1.5 overflow-hidden rounded-[3px] bg-pale"
        aria-hidden="true"
        ><i
          :class="gauge.left < 0 ? 'bg-warn' : 'bg-brand'"
          class="block h-full rounded-[3px]"
          :style="{
            width: `${gauge.buffer > 0 ? Math.min(100, Math.round((gauge.used / gauge.buffer) * 100)) : 100}%`,
          }"
      /></span>
      <span
        :class="gauge.left < 0 ? 'text-warn-ink' : undefined"
        class="m-0 text-13 leading-[1.45] text-ink-3 tabular-nums"
        >{{
          t('accounts.detail.gaugeText', {
            buffer: fmtMoney(gauge.buffer),
            used: fmtMoney(gauge.used),
            left: fmtMoney(gauge.left),
          })
        }}</span
      >
    </div>

    <div
      data-testid="field"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
    >
      <div class="flex flex-wrap items-center gap-2.5">
        <b class="grow">{{ t('accounts.detail.balances') }}</b
        ><Button
          sm
          icon="plus"
          data-testid="add-balance"
          @click="balDlg?.open()"
          >{{ t('accounts.detail.addBalance') }}</Button
        >
      </div>
      <DataTable
        v-if="balRows.length"
        :columns="balCols"
        :rows="balRows"
        row-key="id"
        data-testid="balance-table"
      >
        <template #cell="{ row, col }">
          <IconButton
            v-if="col === 'id'"
            icon="pencil"
            sm
            :label="t('fa.bal.editOf', { date: row.date })"
            @click="openBal(row.id)"
          />
          <span
            v-else
            :class="{ 'm-0 text-13 leading-[1.45] text-ink-3': col === 'note' }"
            >{{ row[col] }}</span
          >
        </template>
      </DataTable>
      <EmptyState
        v-else
        :title="t('fa.bal.none')"
        :hint="t('accounts.detail.noBalance')"
      />
    </div>

    <div
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
      data-testid="account-transfers"
    >
      <div class="flex flex-wrap items-center gap-2.5">
        <b class="grow">{{ t('transfers.listTitle') }}</b
        ><Button
          sm
          icon="plus"
          data-testid="sheet-add-transfer"
          @click="emit('addTransfer', props.accountId)"
          >{{ t('transfers.add') }}</Button
        >
      </div>
      <ListBox
        v-if="xfers.length"
        :label="t('transfers.listTitle')"
      >
        <ListRow
          v-for="r in xfers"
          :key="r.x.id"
          :data-dir="r.out ? 'out' : 'in'"
          :icon="r.icon"
          tone="bal"
          :name="r.x.name"
          :sub="r.sub"
          :amount="r.amount"
          :edit-label="t('fa.editOf', { name: r.x.name })"
          @pick="xfer = r.x"
          @edit="xfer = r.x"
        />
      </ListBox>
      <span
        v-else
        class="m-0 text-13 leading-[1.45] text-ink-3"
        >{{ t('transfers.none') }}</span
      >
    </div>

    <AccountForecast
      v-if="acc"
      :acc="acc"
      :rows="rows"
      :goal-ym="goalYm"
      :limit="limit"
      :year="year"
    />

    <template #foot>
      <Button
        sm
        icon="pencil"
        data-testid="sheet-edit"
        @click="emit('edit')"
        >{{ t('accounts.detail.edit') }}</Button
      >
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="emit('close')"
        >{{ t('common.close') }}</Button
      >
    </template>
  </Dialog>

  <!-- the balance record: its own dialog over the sheet -->
  <BalanceDialogs
    ref="balDlg"
    :account-id="props.accountId"
    :today-str="todayStr"
  />

  <TransferEditor
    v-if="xfer"
    :key="xfer.id"
    :initial="xfer"
    @close="xfer = null"
  />
</template>
