<script setup lang="ts">
import ConfirmBar from '../../../../components/ui/ConfirmBar.vue'
import { mark } from '../../../../components/ui/tone'
import { t } from '../../../../i18n'
import { fmtMoney } from '../../../../lib/display'
import type { SpendMonth } from '../useSpendMonth'

defineProps<{
  monthNo: number
  sum: SpendMonth['sum']['value']
  goes: SpendMonth['goes']['value']
  splits: SpendMonth['splits']['value']
  remText: SpendMonth['remText']
}>()
</script>

<template>
  <section
    data-scard
    class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    data-testid="spend-month"
  >
    <div class="flex flex-wrap items-end justify-between gap-3">
      <span class="flex flex-col gap-1">
        <span class="inline-flex min-w-0 items-center gap-1.5 text-13 font-semibold text-ink-3"
          ><i
            :class="mark('spend')"
            class="inline-block h-2 w-2 flex-none rounded-full"
          />{{ t('spending.d22.monthOut') }}</span
        >
        <b
          data-testid="spmv"
          class="text-26 font-bold tracking-[-0.01em] whitespace-nowrap text-spend-ink tabular-nums max-[760px]:text-22"
          >{{ fmtMoney(sum.total) }}</b
        >
      </span>
      <span class="hidden self-end text-12 text-ink-3 max-[760px]:flex!"
        >{{ t('spending.remainderOf', { month: monthNo }) }}
        <b
          :class="goes.short ? 'text-warn-ink' : 'text-rest-ink'"
          class="tabular-nums"
          :style="{ marginLeft: '4px' }"
          >{{ remText(goes.rem) }}</b
        ></span
      >
      <span
        class="flex flex-wrap gap-x-5.5 gap-y-1.5 text-13 max-[760px]:grid max-[760px]:w-full max-[760px]:grid-cols-[repeat(3,_minmax(0,_1fr))] max-[760px]:gap-2"
      >
        <span
          class="flex flex-col gap-0.5"
          v-for="x in splits"
          :key="x.key"
          :data-split="x.key"
          ><span class="text-12 text-ink-3">{{ x.label }}</span
          ><b class="font-semibold whitespace-nowrap tabular-nums max-[760px]:text-14">{{
            fmtMoney(x.v)
          }}</b></span
        >
      </span>
    </div>
    <ConfirmBar
      :confirmed="sum.confirmed"
      :expected="sum.expected"
      :confirmed-label="t('spending.d22.confirmed')"
      :expected-label="t('spending.d22.expected')"
      :label="
        t('spending.d22.barLabel', {
          ok: fmtMoney(sum.confirmed),
          est: fmtMoney(sum.expected),
        })
      "
    />
  </section>
</template>
