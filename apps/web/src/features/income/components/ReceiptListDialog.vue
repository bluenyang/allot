<script setup lang="ts">
import { toRefs } from 'vue'

import Button from '../../../components/ui/Button.vue'
import Dialog from '../../../components/ui/Dialog.vue'
import ListRow from '../../../components/ui/ListRow.vue'
import SumLine from '../../../components/ui/SumLine.vue'
import { t } from '../../../i18n'
import { fmtDate, fmtMoney } from '../../../lib/display'
import { monthNameOf } from '../format'
import type { IncomeCtx } from '../useIncomePage'

const props = defineProps<{ ctx: IncomeCtx }>()
const { rcList, listed, listedSum, srcText, openReceipt } = toRefs(props.ctx)
</script>

<template>
  <Dialog
    v-if="rcList"
    :title="t('income.receipt.title', { name: rcList.name, month: monthNameOf(rcList.ym) })"
    :hint="t('income.receipt.listDesc')"
    @close="rcList = null"
  >
    <div
      role="list"
      data-testid="receipt-list"
      class="flex flex-col"
    >
      <ListRow
        v-for="r in listed"
        :key="r.id"
        icon="receipt"
        tone="in"
        :name="r.date ? fmtDate(r.date) : t('income.receipt.noDate')"
        :sub="[srcText(r), r.note].filter(Boolean).join(' · ')"
        :amount="fmtMoney(r.amount)"
        :edit-label="t('income.receipt.editName', { amount: fmtMoney(r.amount) })"
        @pick="openReceipt(r)"
        @edit="openReceipt(r)"
      />
    </div>
    <SumLine
      :name="t('income.total')"
      :value="fmtMoney(listedSum)"
      data-testid="receipt-sum"
    />
    <template #foot>
      <Button
        sm
        icon="plus"
        @click="openReceipt(null)"
        >{{ t('income.receipt.add') }}</Button
      >
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="rcList = null"
        >{{ t('common.close') }}</Button
      >
    </template>
  </Dialog>
</template>
