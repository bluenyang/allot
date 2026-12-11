<script setup lang="ts">
import type { MfAccount, MfIncome, MfOutgo } from '@allot/core/money-flow'

import Button from '../../../../components/ui/Button.vue'
import { t } from '../../../../i18n'
import { useFlow } from '../flowKey'

defineProps<{
  pickedAccount: MfAccount
}>()
const {
  f,
  accountOf,
  accTitle,
  targetEdit,
  splitOpen,
  calc,
  payOpen,
  accEdit,
  accView,
  sendFrom,
  outgoEdit,
  sourceOfAccount,
  remainderTarget,
  linkFor,
} = useFlow()
</script>

<template>
  <div
    class="flex flex-wrap items-center gap-2 border-b border-b-pale px-4 py-3.5"
    data-testid="acc-actions"
  >
    <template v-if="pickedAccount.pay">
      <!-- spec 027 R-4: no account set for the salary — link one, or make one -->
      <Button
        v-if="!pickedAccount.accountId"
        sm
        kind="pri"
        icon="link"
        data-testid="link-pay"
        @click="linkFor = { kind: 'pay' }"
        >{{ t('flow.link.payAction') }}</Button
      >
      <Button
        sm
        kind="pri"
        data-testid="edit-pay"
        @click="payOpen = true"
        >{{ t('flow.tryPay') }}</Button
      >
      <Button
        sm
        @click="
          calc = {
            kind: 'leftover',
            name: t('payroll.leftoverName'),
            amount: f.rest.amount,
          }
        "
        >{{ t('flow.calc') }}</Button
      >
      <Button
        sm
        @click="splitOpen = true"
        >{{ t('flow.split') }}</Button
      >
    </template>
    <Button
      v-if="accountOf(pickedAccount)"
      sm
      icon="pencil"
      @click="accEdit = accountOf(pickedAccount)!"
      >{{ t('payroll.editAccount') }}</Button
    >
    <Button
      v-if="pickedAccount.accountId"
      sm
      icon="doc"
      @click="accView = pickedAccount.accountId"
      >{{ t('flow.openAccount') }}</Button
    >
    <Button
      v-if="!pickedAccount.pay && pickedAccount.accountId"
      sm
      icon="plus"
      data-testid="add-target-to"
      @click="targetEdit = { initial: null, accountId: pickedAccount.accountId }"
      >{{ t('flow.acc.addTargetLabel', { name: accTitle(pickedAccount) }) }}</Button
    >
    <Button
      sm
      icon="plus"
      data-testid="add-outgo"
      @click="outgoEdit = { initial: null, source: sourceOfAccount(pickedAccount) }"
      >{{ t('flow.acc.addOutgoLabel', { name: accTitle(pickedAccount) }) }}</Button
    >
    <Button
      sm
      icon="swap"
      data-testid="send-on"
      @click="
        sendFrom = pickedAccount.pay || !pickedAccount.accountId ? 'pay' : pickedAccount.accountId
      "
      >{{ t('flow.sendOn') }}</Button
    >
    <Button
      v-if="remainderTarget && f.rest.to === pickedAccount.id"
      sm
      @click="splitOpen = true"
      >{{ t('flow.split') }}</Button
    >
  </div>
</template>
