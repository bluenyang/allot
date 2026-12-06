<script setup lang="ts">
import Pill from '../../../components/ui/Pill.vue'
import SoonButton from '../../../components/ui/SoonButton.vue'
import { t } from '../../../i18n'
</script>

<template>
  <section
    data-scard
    class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    data-testid="two-factor"
  >
    <div
      data-testid="sch"
      data-sch
      class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
    >
      <h2 class="m-0 text-15 font-bold">{{ t('settings.d22.twoFactor') }}</h2>
      <Pill>{{ t('shell.soon') }}</Pill>
    </div>
    <div
      class="setsrow flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-0 py-2.5 [.setsub_.setsrow+&]:border-t [.setsub_.setsrow+&]:border-t-line"
    >
      <span class="flex min-w-0 [flex:1_1_180px] flex-col gap-0.5"
        ><b
          class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep"
          >{{ t('settings.d22.twoFactorApp') }}</b
        ><small class="text-12 wrap-anywhere text-ink-3">{{
          t('settings.d22.twoFactorDesc')
        }}</small></span
      ><SoonButton sm>{{ t('settings.d22.turnOn') }}</SoonButton>
    </div>
  </section>
</template>
