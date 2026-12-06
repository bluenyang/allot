<script setup lang="ts">
import HelpButton from '../../../components/ui/HelpButton.vue'
import Pill from '../../../components/ui/Pill.vue'
import SoonButton from '../../../components/ui/SoonButton.vue'
import { t } from '../../../i18n'
// AI 모델 (준비 중, as before)
const PROVIDERS = ['Anthropic Claude', 'OpenAI', 'Google Gemini', 'OpenAI compatible']
</script>

<template>
  <section
    data-scard
    class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    data-testid="ai-models"
  >
    <div
      data-testid="sch"
      data-sch
      class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
    >
      <h2 class="m-0 text-15 font-bold">
        {{ t('settingsAi.modelTitle') }}<HelpButton :text="t('settingsAi.modelText')" />
      </h2>
      <SoonButton
        sm
        icon="plus"
        >{{ t('settings.d22.addModel') }}</SoonButton
      >
    </div>
    <ul class="m-0 flex list-none flex-col p-0">
      <li
        v-for="p in PROVIDERS"
        :key="p"
        aria-disabled="true"
        class="off flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-t-line px-0 py-3 opacity-70"
      >
        <span class="flex min-w-0 [flex:1_1_180px] flex-col gap-0.5"
          ><b
            class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep"
            >{{ p }}</b
          ><small class="text-12 wrap-anywhere text-ink-3">{{
            t('settingsAi.notConnected')
          }}</small></span
        ><Pill>{{ t('shell.soon') }}</Pill>
      </li>
    </ul>
  </section>
</template>
