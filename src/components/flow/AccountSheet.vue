<script setup lang="ts">
// 통장 보기 (spec 013 S-5…S-8, spec 019 S-8; 0.1.10 rebuild in the kit's large dialog): the account's bank line, role and
// the targets it receives, the stopped note, the buffer gauge, the balance records (date, balance, money put in at once,
// memo; added, changed and deleted through the API in a dialog of their own), the regular transfers in and out of the
// account (a new one is the page's TransferEditor, `addTransfer`; an existing one opens here), and the next 12 months
// forecast from the last record (projectAccount, holidays by offDays as before) with the goal and yearly-limit lines.
// Editing the account itself is the page's AccountDialog (`edit`).
import { computed, ref, watch } from 'vue'

import type { AccountTransfer, Balance } from '../../data/types'
import { t } from '../../i18n'
import { bankLine, targetsOf, transfersOf } from '../../lib/accounts'
import {
  addYm,
  bufferGauge,
  goalMonth,
  needsHolidays,
  projectAccount,
  yearContribution,
  ymLabel,
  ymd,
} from '../../lib/calc'
import { fmtMoney } from '../../lib/display'
import { offDays } from '../../lib/holidays-lazy'
import { knownIcon, transferDefault } from '../../lib/icon-pick'
import { hasPeriod, periodLabel, thisYm } from '../../lib/month'
import { localToday } from '../../lib/now'
import { store } from '../../lib/store'
import { useEditor } from '../../lib/useEditor'
import Button from '../ui/Button.vue'
import DangerBox from '../ui/DangerBox.vue'
import DataTable from '../ui/DataTable.vue'
import DateField from '../ui/DateField.vue'
import Dialog from '../ui/Dialog.vue'
import EmptyState from '../ui/EmptyState.vue'
import Field from '../ui/Field.vue'
import HelpButton from '../ui/HelpButton.vue'
import IconButton from '../ui/IconButton.vue'
import ListBox from '../ui/ListBox.vue'
import ListRow from '../ui/ListRow.vue'
import MoneyInput from '../ui/MoneyInput.vue'
import Note from '../ui/Note.vue'
import Pill from '../ui/Pill.vue'
import TextArea from '../ui/TextArea.vue'
import TransferEditor from './TransferEditor.vue'

const props = defineProps<{ accountId: string }>()
const emit = defineEmits<{ close: []; edit: []; addTransfer: [fromId: string] }>()

const acc = computed(() => store.accounts.find((a) => a.id === props.accountId) ?? null)
// The account went away (deleted elsewhere, or a reload without it): nothing to show.
watch(acc, (a) => {
  if (!a) emit('close')
})

const todayStr = ymd(localToday())
const now = thisYm()
const balances = computed(() =>
  store.balances
    .filter((b) => b.accountId === props.accountId)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)),
)

// Holidays for the day shift, from the month before the last record to after the forecast (a range of dates, by
// calendar months; the months themselves are read with the store's own list).
const off = computed<ReadonlySet<string>>(() => {
  if (!needsHolidays(store.settings, store.schedules)) return new Set()
  const first = balances.value[0]?.date.slice(0, 7) ?? now
  const from = first < now ? first : now
  return offDays(store.holidaySets, `${addYm(from, -2)}-01`, `${addYm(now, 14)}-01`) ?? new Set()
})
const rows = computed(() =>
  acc.value ? projectAccount(acc.value, store, off.value, now, 12) : null,
)
const goalYm = computed(() =>
  acc.value && acc.value.goal !== null && acc.value.goal !== undefined
    ? goalMonth(acc.value, store, off.value)
    : null,
)
// the yearly limit counts a calendar year on every month basis (spec 018 S-3)
const year = Number(todayStr.slice(0, 4))
const limit = computed(() => {
  const a = acc.value
  if (!a || a.annualLimit === null || a.annualLimit === undefined) return null
  const sum = yearContribution(a, store, off.value, year)
  const state = sum > a.annualLimit ? 'over' : sum >= a.annualLimit * 0.9 ? 'near' : null
  return { sum, limit: a.annualLimit, state }
})
const gauge = computed(() => (acc.value ? bufferGauge(acc.value, store, todayStr) : null))
const receives = computed(() =>
  targetsOf(store.targets, props.accountId)
    .map((x) => x.name)
    .join(', '),
)
const sub = computed(() =>
  acc.value ? [bankLine(acc.value), acc.value.role].filter(Boolean).join(' · ') : '',
)

// the forecast as a kit table: the month (with the goal mark and the month's dates), in, out, the month-end balance
const projCols = computed(() => [
  { key: 'ym' as const, label: t('accounts.detail.colYm') },
  { key: 'inflow' as const, label: t('accounts.detail.colIn'), right: true },
  { key: 'outflow' as const, label: t('accounts.detail.colOut'), right: true },
  { key: 'end' as const, label: t('accounts.detail.colEnd'), right: true, strong: true },
])
const projRows = computed(() =>
  (rows.value ?? []).map((r) => ({
    ym: r.ym,
    inflow: r.inflow ? fmtMoney(r.inflow) : '—',
    outflow: r.outflow ? fmtMoney(r.outflow) : '—',
    end: fmtMoney(r.end),
  })),
)

// ---------- regular transfers (spec 019 S-8) ----------
/** an existing transfer opened from this sheet (a new one is the page's editor: `addTransfer`) */
const xfer = ref<AccountTransfer | null>(null)
const nameOf = (id: string) => store.accounts.find((a) => a.id === id)?.name ?? ''
const xfers = computed(() =>
  transfersOf(store.transfers, props.accountId).map((x) => {
    const out = x.fromAccountId === props.accountId
    const line = out
      ? t('transfers.lineOut', { to: nameOf(x.toAccountId), day: x.day })
      : t('transfers.lineIn', { from: nameOf(x.fromAccountId), day: x.day })
    const stop = x.stopYm ? t('transfers.until', { ym: ymLabel(x.stopYm) }) : ''
    return {
      x,
      out,
      icon:
        knownIcon(x.icon) ?? transferDefault(store.accounts.find((a) => a.id === x.toAccountId)),
      sub: [out ? t('transfers.out') : t('transfers.in'), line, stop].filter(Boolean).join(' · '),
      amount: `${out ? '−' : '+'}${fmtMoney(x.amount)}`,
    }
  }),
)

// ---------- balance records ----------
const bal = useEditor(
  'balances',
  (): Balance => ({
    id: '',
    accountId: props.accountId,
    date: todayStr,
    amount: null as unknown as number,
    note: '',
  }),
  (b) =>
    !/^\d{4}-\d{2}-\d{2}$/.test(b.date)
      ? t('accounts.balance.needDate')
      : typeof b.amount !== 'number' || !(b.amount >= 0)
        ? t('accounts.balance.needAmount')
        : null,
)
const balItem = bal.item
const balAmount = computed({
  get: () => (typeof balItem.value?.amount === 'number' ? balItem.value.amount : null),
  set: (v: number | null) => {
    balItem.value!.amount = v as number
  },
})
// money put in at once that day (review 1 F-12): empty = none; the yearly contribution counts it
const balDeposit = computed({
  get: () => balItem.value?.deposit ?? null,
  set: (v: number | null) => {
    balItem.value!.deposit = v
  },
})
const balNote = computed({
  get: () => balItem.value?.note ?? '',
  set: (v: string) => {
    balItem.value!.note = v
  },
})
const balDate = computed({
  get: () => balItem.value?.date ?? '',
  set: (v: string) => {
    balItem.value!.date = v
  },
})
const balCols = computed(() => [
  { key: 'date' as const, label: t('accounts.detail.colDate') },
  { key: 'amount' as const, label: t('accounts.detail.colAmount'), right: true, strong: true },
  { key: 'deposit' as const, label: t('accounts.balance.deposit'), right: true },
  { key: 'note' as const, label: t('accounts.detail.colMemo') },
  { key: 'id' as const, label: t('accounts.colAction') },
])
const balRows = computed(() =>
  balances.value.map((b) => ({
    id: b.id,
    date: b.date,
    amount: fmtMoney(b.amount),
    deposit: b.deposit ? fmtMoney(b.deposit) : '—',
    note: b.note ?? '',
  })),
)
const openBal = (id: string) => {
  const b = balances.value.find((x) => x.id === id)
  if (b) bal.open(b)
}
const askBalDel = ref(false)
async function confirmBalDelete() {
  askBalDel.value = false
  await bal.remove()
}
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
      class="fld flex min-w-0 flex-col gap-2"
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
          class="block h-full rounded-[3px]"
          :style="{
            width: `${gauge.buffer > 0 ? Math.min(100, Math.round((gauge.used / gauge.buffer) * 100)) : 100}%`,
            background: gauge.left < 0 ? 'var(--warn)' : 'var(--brand)',
          }"
      /></span>
      <span
        class="m-0 text-13 leading-[1.45] text-ink-3 tabular-nums"
        :style="gauge.left < 0 ? { color: 'var(--warn-ink)' } : undefined"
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
      class="fld flex min-w-0 flex-col gap-2"
    >
      <div class="flex flex-wrap items-center gap-2.5">
        <b class="grow">{{ t('accounts.detail.balances') }}</b
        ><Button
          sm
          icon="plus"
          data-testid="add-balance"
          @click="bal.open()"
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
      class="fld flex min-w-0 flex-col gap-2"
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

    <div
      class="fld flex min-w-0 flex-col gap-2"
      data-testid="account-forecast"
    >
      <b
        >{{ t('accounts.detail.projTitle')
        }}<HelpButton
          v-if="rows"
          :text="t('accounts.detail.projNote')"
      /></b>
      <span
        v-if="!rows"
        class="m-0 text-13 leading-[1.45] text-ink-3"
        >{{ t('accounts.detail.noBalance') }}</span
      >
      <template v-else>
        <span
          v-if="acc.goal !== null && acc.goal !== undefined"
          class="m-0 text-13 leading-[1.45] text-ink-3 tabular-nums"
          >{{
            goalYm
              ? t('accounts.detail.goalLine', { goal: fmtMoney(acc.goal), ym: ymLabel(goalYm) })
              : t('accounts.detail.goalNone', { goal: fmtMoney(acc.goal) })
          }}</span
        >
        <span
          v-if="limit"
          class="m-0 text-13 leading-[1.45] text-ink-3 tabular-nums"
          :style="limit.state ? { color: 'var(--warn-ink)' } : undefined"
          data-testid="limit-line"
        >
          {{
            t('accounts.detail.limitLine', {
              year,
              sum: fmtMoney(limit.sum),
              limit: fmtMoney(limit.limit),
            })
          }}<template v-if="limit.state">
            ·
            {{
              limit.state === 'over'
                ? t('accounts.detail.limitOver')
                : t('accounts.detail.limitNear')
            }}</template
          >
        </span>
        <DataTable
          :columns="projCols"
          :rows="projRows"
          row-key="ym"
        >
          <template #cell="{ row, col }">
            <span
              v-if="col === 'ym'"
              class="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums"
            >
              {{ ymLabel(row.ym)
              }}<Pill
                v-if="goalYm === row.ym"
                tone="brand"
                >{{ t('accounts.detail.goalMark') }}</Pill
              >
              <small
                v-if="hasPeriod"
                class="m-0 [flex-basis:100%] text-13 leading-[1.45] text-ink-3"
                data-testid="forecast-period"
                >{{ periodLabel(row.ym) }}</small
              >
            </span>
            <template v-else>{{ row[col] }}</template>
          </template>
        </DataTable>
      </template>
    </div>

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
  <Dialog
    v-if="balItem"
    :key="balItem.id || 'new'"
    :title="balItem.id ? t('accounts.balance.editTitle') : t('accounts.balance.addTitle')"
    :hint="t('accounts.balance.desc')"
    @close="bal.close"
  >
    <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
      <Field
        class="gap-2!"
        v-slot="{ id, lid }"
        :label="t('accounts.balance.date')"
        req
        as-button
        ><DateField
          :id="id"
          v-model="balDate"
          :labelledby="lid"
          :today="todayStr"
          data-testid="bl-date"
      /></Field>
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('accounts.balance.amount')"
        req
        ><MoneyInput
          :id="id"
          v-model="balAmount"
          data-testid="bl-amount"
      /></Field>
    </div>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('accounts.balance.deposit')"
      opt
      :hint="t('accounts.balance.depositHint')"
      ><MoneyInput
        :id="id"
        v-model="balDeposit"
        data-testid="bl-deposit"
    /></Field>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('accounts.balance.note')"
      opt
      ><TextArea
        :id="id"
        v-model="balNote"
        data-testid="bl-note"
    /></Field>
    <DangerBox
      v-if="balItem.id"
      :title="t('fa.bal.deleteHead')"
      :text="t('fa.bal.deleteText')"
    >
      <Button
        sm
        kind="bad"
        icon="trash"
        @click="askBalDel = true"
        >{{ t('common.delete') }}</Button
      >
    </DangerBox>
    <Note
      v-if="bal.error.value"
      warn
      role="alert"
      >{{ bal.error.value }}</Note
    >
    <template #foot>
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="bal.close"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="pri"
        :disabled="bal.busy.value"
        @click="bal.save"
        >{{ t('common.save') }}</Button
      >
    </template>
  </Dialog>
  <Dialog
    v-if="askBalDel && balItem"
    :title="t('common.deleteAsk', { name: balItem.date })"
    :width="480"
    @close="askBalDel = false"
  >
    <Note>{{ t('common.deleteAskNote') }}</Note>
    <template #foot>
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="askBalDel = false"
        >{{ t('fa.keep') }}</Button
      >
      <Button
        sm
        kind="danger"
        :disabled="bal.busy.value"
        @click="confirmBalDelete"
        >{{ t('common.delete') }}</Button
      >
    </template>
  </Dialog>

  <TransferEditor
    v-if="xfer"
    :key="xfer.id"
    :initial="xfer"
    @close="xfer = null"
  />
</template>
