<script setup lang="ts">
import AccountDialog from '../../../../components/account/AccountDialog.vue'
import AccountSheet from '../../../../components/flow/AccountSheet.vue'
import AdjustDialog from '../../../../components/flow/AdjustDialog.vue'
import CalcDialog from '../../../../components/flow/CalcDialog.vue'
import CardEditor from '../../../../components/flow/CardEditor.vue'
import CardPayDialog from '../../../../components/flow/CardPayDialog.vue'
import ChangeFromDialog from '../../../../components/flow/ChangeFromDialog.vue'
import FlowEditDialog from '../../../../components/flow/FlowEditDialog.vue'
import LinkDialog from '../../../../components/flow/LinkDialog.vue'
import OutgoCardEditor from '../../../../components/flow/OutgoCardEditor.vue'
import PayTryDialog from '../../../../components/flow/PayTryDialog.vue'
import PhaseEditor from '../../../../components/flow/PhaseEditor.vue'
import PickAccountDialog from '../../../../components/flow/PickAccountDialog.vue'
import SendDialog from '../../../../components/flow/SendDialog.vue'
import SplitDialog from '../../../../components/flow/SplitDialog.vue'
import TargetEditor from '../../../../components/flow/TargetEditor.vue'
import TransferEditor from '../../../../components/flow/TransferEditor.vue'
import { store } from '../../../../lib/store'
import { useFlow } from '../flowKey'

const {
  pick,
  ym,
  payTry,
  f,
  payName,
  targetEdit,
  phaseEdit,
  splitOpen,
  adjusting,
  calc,
  payOpen,
  accEdit,
  accView,
  cardEdit,
  xferEdit,
  sendFrom,
  outgoEdit,
  changing,
  pickFor,
  linkOpen,
  cardPay,
  editOpen,
  newAccount,
  newPhaseFrom,
  editTargetFrom,
} = useFlow()
</script>

<template>
  <TargetEditor
    v-if="targetEdit"
    :key="targetEdit.initial?.id ?? `new-${targetEdit.accountId ?? ''}`"
    :initial="targetEdit.initial"
    :account-id="targetEdit.accountId"
    :ym="ym"
    @close="targetEdit = null"
  />
  <PhaseEditor
    v-if="phaseEdit"
    :key="phaseEdit.initial?.id ?? `new-${phaseEdit.draft?.from ?? ''}`"
    :initial="phaseEdit.initial"
    :draft="phaseEdit.draft"
    :ym="ym"
    @close="phaseEdit = null"
  />
  <FlowEditDialog
    v-if="editOpen"
    :key="`fe-${editOpen.targetId ?? ''}-${ym}`"
    :ym="ym"
    :pay="f.totals.in"
    :target-id="editOpen.targetId"
    @close="editOpen = null"
    @new-phase="newPhaseFrom"
    @edit-target="editTargetFrom"
  />
  <SplitDialog
    v-if="splitOpen"
    :remainder="f.rest.amount"
    @close="splitOpen = false"
  />
  <AdjustDialog
    v-if="adjusting"
    :key="`${adjusting.id}-${ym}`"
    :target="adjusting"
    :ym="ym"
    :pay="f.totals.in"
    @close="adjusting = null"
  />
  <CalcDialog
    v-if="calc"
    :kind="calc.kind"
    :name="calc.name"
    :amount="calc.amount"
    :ym="ym"
    :pay="f.totals.in"
    @close="calc = null"
    @pay="
      calc = null;
      payOpen = true
    "
  />
  <PayTryDialog
    v-if="payOpen"
    :pay="f.totals.in"
    :income="f.money.income.total"
    @close="payOpen = false"
    @apply="
      (v) => {
        payTry = v === f.money.income.total ? null : v
        payOpen = false
      }
    "
  />
  <AccountDialog
    v-if="accEdit !== undefined"
    :key="accEdit?.id ?? 'new'"
    :initial="accEdit"
    @close="accEdit = undefined"
  />
  <AccountSheet
    v-if="accView"
    :account-id="accView"
    @close="accView = null"
    @edit="
      accEdit = store.accounts.find((a) => a.id === accView) ?? undefined;
      accView = null
    "
    @add-transfer="
      (id) => {
        xferEdit = { initial: null, fromId: id }
        accView = null
      }
    "
  />
  <CardEditor
    v-if="cardEdit !== undefined"
    :key="cardEdit?.id ?? 'new'"
    :initial="cardEdit"
    @close="cardEdit = undefined"
  />
  <TransferEditor
    v-if="xferEdit"
    :key="xferEdit.initial?.id ?? `new-${xferEdit.fromId ?? ''}`"
    :initial="xferEdit.initial"
    :from-id="xferEdit.fromId"
    @close="xferEdit = null"
  />
  <SendDialog
    v-if="sendFrom"
    :key="`send-${sendFrom}`"
    :from-id="sendFrom"
    :ym="ym"
    :pay-name="payName"
    @close="sendFrom = null"
  />
  <OutgoCardEditor
    v-if="outgoEdit"
    :key="
      outgoEdit.initial?.id ??
      `new-${outgoEdit.source?.accountId ?? outgoEdit.source?.income ?? ''}`
    "
    :initial="outgoEdit.initial"
    :source="outgoEdit.source"
    @close="outgoEdit = null"
  />
  <ChangeFromDialog
    v-if="changing"
    :kind="changing.kind"
    :id="changing.id"
    :ym="ym"
    :pay-name="payName"
    @close="changing = null"
    @done="
      changing = null;
      pick = null
    "
  />
  <PickAccountDialog
    v-if="pickFor"
    :target-id="pickFor"
    :ym="ym"
    @close="pickFor = null"
    @new-account="newAccount"
  />
  <LinkDialog
    v-if="linkOpen"
    @close="linkOpen = false"
    @new-account="newAccount"
  />
  <CardPayDialog
    v-if="cardPay"
    :card-id="cardPay"
    @close="cardPay = null"
  />
</template>
