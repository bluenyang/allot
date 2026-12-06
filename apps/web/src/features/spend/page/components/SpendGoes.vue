<script setup lang="ts">
import { flowTo } from '../../../../components/home/useHome'
import HelpButton from '../../../../components/ui/HelpButton.vue'
import OpenLink from '../../../../components/ui/OpenLink.vue'
import PanelRow from '../../../../components/ui/PanelRow.vue'
import Pill from '../../../../components/ui/Pill.vue'
import { mark } from '../../../../components/ui/tone'
import { t } from '../../../../i18n'
import { fmtMoney } from '../../../../lib/display'
import type { SpendMonth } from '../useSpendMonth'

defineProps<{
  ym: string
  monthNo: number
  goes: SpendMonth['goes']['value']
  remText: SpendMonth['remText']
}>()
</script>

<template>
  <section
    data-scard
    class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    data-testid="spend-goes"
  >
    <div
      data-testid="sch"
      data-sch
      class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
    >
      <h2 class="m-0 text-15 font-bold">
        {{ t('spending.d22.goesTitle') }}<HelpButton :text="t('spending.d22.goesHelp')" />
      </h2>
      <OpenLink
        :to="flowTo(ym)"
        :name="t('mf.title')"
      />
    </div>
    <div>
      <PanelRow
        plain
        :name="t('spending.fromRemainder')"
        :sub="
          t('spending.stackLabel', {
            general: fmtMoney(goes.general),
            inst: fmtMoney(goes.inst),
          })
        "
        :dot="mark('spend')"
        :amount="fmtMoney(goes.out)"
        data-testid="strip-out"
      />
      <PanelRow
        plain
        :name="t('spending.toTransfer')"
        :sub="
          [
            `${t('spending.transferLine')} ${goes.add ? `${fmtMoney(goes.before)} → ${fmtMoney(goes.after)}` : fmtMoney(goes.after)}`,
            goes.itemText,
          ]
            .filter(Boolean)
            .join(' · ')
        "
        :dot="mark('out')"
        :amount="fmtMoney(goes.add)"
      />
      <PanelRow
        plain
        :name="t('spending.remainderOf', { month: monthNo })"
        :sub="
          goes.out || goes.add ? t('spending.afterDist', { amount: fmtMoney(goes.remBefore) }) : ''
        "
        :dot="goes.short ? mark('warn') : mark('rest')"
        :amount="remText(goes.rem)"
        data-testid="spend-rest"
      />
    </div>
    <span
      v-if="goes.short"
      class="flex flex-wrap items-center gap-2.5"
      ><Pill
        tone="warn"
        icon="alert"
        >{{ t('spending.short') }}</Pill
      ></span
    >
  </section>
</template>
