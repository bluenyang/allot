<script setup lang="ts">
import Button from '../../../../components/ui/Button.vue'
import IconButton from '../../../../components/ui/IconButton.vue'
import InfoPanel from '../../../../components/ui/InfoPanel.vue'
import KvList from '../../../../components/ui/KvList.vue'
import { t } from '../../../../i18n'
import { useFlow } from '../flowKey'
import BoxAccountActions from './BoxAccountActions.vue'
import BoxAccountIn from './BoxAccountIn.vue'
import BoxAccountMore from './BoxAccountMore.vue'
import BoxAccountOut from './BoxAccountOut.vue'
import BoxIncome from './BoxIncome.vue'
import BoxMonth from './BoxMonth.vue'
import BoxOutgo from './BoxOutgo.vue'
import BoxPhase from './BoxPhase.vue'
import BoxUnlinked from './BoxUnlinked.vue'

const {
  pick,
  pickedAccount,
  pickedOutgo,
  pickedIncome,
  pickedUnlinked,
  boxTitle,
  phaseView,
  boxHead,
  boxEdit,
  boxFoot,
  phone,
} = useFlow()
</script>

<template>
  <!-- the info box (the design's 고른 카드 내역): shows only (a bottom sheet on a phone when a card is picked) -->
  <div
    data-testid="sheetbg"
    v-if="phone && pick"
    class="hidden max-[760px]:fixed max-[760px]:inset-0 max-[760px]:z-65 max-[760px]:block max-[760px]:bg-scrim"
    aria-hidden="true"
    @click="pick = null"
  />
  <InfoPanel
    class="[flex:1_1_280px]!"
    :title="boxTitle"
    :label="t('mf.boxLabel')"
    :kind="boxHead?.kind"
    :amount="boxHead?.amount"
    :amount-color="boxHead?.color"
    :sub="boxHead?.sub"
    :class="[
      'fbox',
      {
        'sheet max-[760px]:fixed max-[760px]:right-0 max-[760px]:bottom-0 max-[760px]:left-0 max-[760px]:z-66 max-[760px]:max-h-[85vh] max-[760px]:overflow-y-auto max-[760px]:rounded-[12px_12px_0_0] max-[760px]:border max-[760px]:border-line-2 max-[760px]:shadow-[0_16px_40px_var(--sh-18)] max-[760px]:[border-bottom:0]':
          phone && !!pick,
      },
    ]"
    data-testid="flow-box"
    :data-sheet="phone && !!pick ? '' : undefined"
    :data-pick="pick ?? ''"
  >
    <template
      v-if="pick"
      #actions
    >
      <div class="flex flex-none flex-wrap items-center justify-end gap-2">
        <Button
          v-if="boxEdit"
          sm
          kind="pri"
          icon="pencil"
          data-testid="box-edit"
          @click="boxEdit()"
          >{{ t('flow.edit') }}</Button
        >
        <IconButton
          v-if="phone"
          icon="x"
          :label="t('common.close')"
          @click="pick = null"
        />
        <Button
          v-else
          sm
          kind="ghost"
          icon="chev-l"
          data-testid="box-month"
          @click="pick = null"
          >{{ t('mf.backToMonth') }}</Button
        >
      </div>
    </template>

    <!-- ===== the month ===== -->
    <BoxMonth v-if="!pick" />

    <!-- ===== a phase ===== -->
    <BoxPhase
      v-else-if="phaseView"
      :phase-view="phaseView"
    />

    <!-- ===== an income ===== -->
    <BoxIncome
      v-else-if="pickedIncome"
      :picked-income="pickedIncome"
    />

    <!-- ===== a target with no account ===== -->
    <BoxUnlinked
      v-else-if="pickedUnlinked"
      :picked-unlinked="pickedUnlinked"
    />

    <!-- ===== an account ===== -->
    <template v-else-if="pickedAccount">
      <BoxAccountIn :picked-account="pickedAccount" />
      <BoxAccountOut :picked-account="pickedAccount" />
      <BoxAccountMore :picked-account="pickedAccount" />
      <BoxAccountActions :picked-account="pickedAccount" />
    </template>

    <!-- ===== an outgo card ===== -->
    <BoxOutgo
      v-else-if="pickedOutgo"
      :picked-outgo="pickedOutgo"
    />

    <div
      v-if="boxFoot"
      data-sec
      class="group/sec flex flex-col gap-2 border-b border-b-pale px-3.5 py-2.5 [border-bottom:0]!"
    >
      <KvList
        box
        :warn="boxFoot.warn"
        :items="boxFoot.items"
        data-testid="box-foot"
      />
    </div>
    <template #foot
      ><span class="[flex:1_1_100%] text-12 text-ink-3">{{ t('mf.boxFoot') }}</span></template
    >
  </InfoPanel>
</template>
