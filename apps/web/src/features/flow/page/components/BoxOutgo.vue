<script setup lang="ts">
import type { MfAccount, MfIncome, MfOutgo } from '@allot/core/money-flow'

import Button from '../../../../components/ui/Button.vue'
import IconButton from '../../../../components/ui/IconButton.vue'
import OpenLink from '../../../../components/ui/OpenLink.vue'
import PanelRow from '../../../../components/ui/PanelRow.vue'
import PanelSection from '../../../../components/ui/PanelSection.vue'
import { ink, mark } from '../../../../components/ui/tone'
import { t } from '../../../../i18n'
import { fmtMoney } from '../../../../lib/display'
import { dateLabel } from '../../../../lib/flow-look'
import { store } from '../../../../lib/store'
import { useFlow } from '../flowKey'
import { itemType } from '../useFlowNames'

defineProps<{
  pickedOutgo: MfOutgo
}>()
const { f, payName, titleOf, carrierOf, itemName, select, cardEdit, cardPay, editOutgo } = useFlow()
</script>

<template>
  <PanelSection
    :title="t(`mf.okind.${pickedOutgo.kind}`)"
    data-testid="outgo-box"
  >
    <template #right
      ><span
        class="text-12 text-ink-3 tabular-nums"
        data-testid="outgo-date"
        >{{
          pickedOutgo.kind === 'bill'
            ? t('flow.bill.on', { date: dateLabel(pickedOutgo.date, f.period) })
            : t('flow.oc.on', { name: titleOf(pickedOutgo.account) })
        }}</span
      ></template
    >
    <b
      data-testid="big"
      class="text-spend-ink tabular-nums"
      >{{ fmtMoney(pickedOutgo.amount) }}</b
    >
    <div>
      <PanelRow
        v-for="(i, n) in pickedOutgo.items"
        :key="`${i.id}:${n}`"
        plain
        data-testid="outgo-item"
        :data-type="i.type"
        :name="i.name"
        :sub="
          [
            itemType(i.type),
            dateLabel(i.date, f.period),
            i.actual !== undefined && i.actual !== i.amount
              ? t('mf.actualWas', { amount: fmtMoney(i.actual) })
              : '',
            i.noAccount ? t('mf.noPayAccount') : '',
          ]
            .filter(Boolean)
            .join(' · ')
        "
        :dot="mark('spend')"
        :amount="fmtMoney(i.amount)"
      />
    </div>
    <span
      v-if="!pickedOutgo.items.length"
      class="text-12 text-ink-3"
      >{{ t('flow.oc.none') }}</span
    >
  </PanelSection>
  <!-- R-3: an item the user put here that is counted in another card: said, never ₩0 -->
  <PanelSection
    v-if="pickedOutgo.moved.length"
    :title="t('mf.movedTitle')"
    data-testid="moved"
  >
    <div
      v-for="m in pickedOutgo.moved"
      :key="`${m.type}:${m.id}`"
      class="flex items-center gap-0.5 [&>:first-child]:min-w-0 [&>:first-child]:flex-1"
      data-testid="moved-item"
      :data-where="m.where"
    >
      <PanelRow
        plain
        :name="itemName(m.type, m.id)"
        :sub="t('mf.movedTo', { name: titleOf(m.where) })"
        dot="bg-neutral"
        :amount="fmtMoney(m.amount)"
      />
      <IconButton
        icon="chev-r"
        sm
        :label="t('flow.see')"
        @click="select(m.where)"
      />
    </div>
    <span class="text-12 text-ink-3">{{ t('mf.movedNote') }}</span>
  </PanelSection>
  <PanelSection :title="t('flow.bill.who')">
    <span
      class="text-12 text-ink-3"
      data-testid="outgo-who"
      >{{
        carrierOf(pickedOutgo.accountId)
          ? t('flow.bill.by', { name: carrierOf(pickedOutgo.accountId) })
          : pickedOutgo.account === f.pay
            ? t('flow.bill.apart', { pay: payName })
            : t('mf.ownMoney', { name: titleOf(pickedOutgo.account) })
      }}</span
    >
  </PanelSection>
  <div class="flex flex-wrap items-center gap-2 border-b border-b-pale px-4 py-3.5">
    <Button
      v-if="pickedOutgo.kind === 'user'"
      sm
      icon="pencil"
      data-testid="edit-outgo"
      @click="editOutgo(pickedOutgo.outgoId)"
      >{{ t('flow.edit') }}</Button
    >
    <template
      v-if="pickedOutgo.kind === 'bill' && store.cards.find((c) => c.id === pickedOutgo!.cardId)"
    >
      <Button
        sm
        icon="pencil"
        @click="cardEdit = store.cards.find((c) => c.id === pickedOutgo!.cardId)!"
        >{{ t('mf.editCard') }}</Button
      >
      <Button
        sm
        icon="swap"
        data-testid="card-pay-change"
        @click="cardPay = pickedOutgo.cardId!"
        >{{ t('flow.cardPay.change') }}</Button
      >
    </template>
    <OpenLink
      v-if="pickedOutgo.kind === 'subs' || pickedOutgo.kind === 'bill'"
      to="/spend/subs"
      :name="t('mf.kind.subs')"
    />
    <OpenLink
      v-if="pickedOutgo.kind === 'living'"
      to="/living"
      :name="t('shell.pages.living')"
    />
    <OpenLink
      v-if="pickedOutgo.kind === 'spend'"
      to="/spend/general"
      :name="t('shell.pages.spend')"
    />
    <Button
      sm
      icon="swap"
      @click="select(pickedOutgo.account)"
      >{{ t('mf.seeOf', { name: titleOf(pickedOutgo.account) }) }}</Button
    >
  </div>
</template>
