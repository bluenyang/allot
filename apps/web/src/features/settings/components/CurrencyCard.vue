<script setup lang="ts">
import Button from '../../../components/ui/Button.vue'
import HelpButton from '../../../components/ui/HelpButton.vue'
import IconButton from '../../../components/ui/IconButton.vue'
import ReadValue from '../../../components/ui/ReadValue.vue'
import { t } from '../../../i18n'
import type { FxRow } from '../fx'
import { c, g } from '../text'
import { useFxRows } from '../useFxRows'

// 통화: KRW fixed, USD and the listed currencies; 지금 갱신, add and edit (the dialog is the parent's)
const emit = defineEmits<{ edit: [row: FxRow | null] }>()
const { fxRows, curName, usesText, whyText, modeText, rateText, anyAuto, refreshing, refreshFx } =
  useFxRows()
</script>

<template>
  <section
    data-scard
    class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    data-testid="set-currency"
  >
    <div
      data-testid="sch"
      data-sch
      class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
    >
      <h2 class="m-0 text-15 font-bold">
        {{ g('sectionCurrency')
        }}<HelpButton :text="`${g('sectionCurrencyDesc')}\n${g('fxHint')}`" />
      </h2>
      <span class="flex flex-wrap items-center gap-1.5"
        ><Button
          v-if="anyAuto"
          sm
          kind="ghost"
          icon="refresh"
          :disabled="refreshing"
          @click="refreshFx"
          >{{ refreshing ? c('refreshing') : c('refresh') }}</Button
        >
        <Button
          sm
          icon="plus"
          data-testid="fx-add"
          @click="emit('edit', null)"
          >{{ t('settings.d22.addFx') }}</Button
        ></span
      >
    </div>
    <div
      data-testid="field"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-1.5"
    >
      <span
        data-testid="field-label"
        id="g-cur"
        class="m-0 block text-12 font-semibold text-label"
        >{{ g('baseCurrency') }}</span
      ><ReadValue aria-labelledby="g-cur">{{ c('baseFixed') }}</ReadValue
      ><span class="text-12 text-ink-3">{{ c('baseNote') }}</span>
    </div>
    <div
      data-testid="field"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-1.5"
    >
      <span
        data-testid="field-label"
        class="m-0 block text-12 font-semibold text-label"
        >{{ g('otherCurrencies') }}</span
      >
      <ul
        class="m-0 flex list-none flex-col p-0"
        :aria-label="g('otherCurrencies')"
      >
        <li
          class="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-t-line px-0 py-3"
          v-for="r in fxRows"
          :key="r.id ?? 'USD'"
          :data-fx="r.code"
        >
          <span
            class="inline-flex min-w-11 flex-none justify-center rounded-full bg-brand-soft px-1.75 py-0.5 font-['IBM_Plex_Mono',_monospace] text-12 font-semibold text-brand"
            >{{ r.code }}</span
          >
          <span class="flex min-w-0 [flex:1_1_180px] flex-col gap-0.5"
            ><b
              class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep"
              >{{ r.code === 'USD' ? g('usd') : curName(r.code) }}</b
            ><small class="text-12 wrap-anywhere text-ink-3"
              >{{ usesText(r.code) }} · {{ g('fxBuffer', { n: r.buffer }) }}</small
            ></span
          >
          <span
            class="r flex min-w-0 [flex:0_1_auto] flex-col items-end gap-0.5 text-right max-[760px]:items-start max-[760px]:text-left"
            ><b
              class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep tabular-nums"
              >{{ rateText(r) }}</b
            ><small
              class="text-12 wrap-anywhere text-ink-3"
              :class="{ 'text-warn-ink!': r.auto && r.autoError }"
              >{{ modeText(r) }}</small
            ></span
          >
          <IconButton
            icon="pencil"
            :label="c('editLabel', { code: r.code })"
            @click="emit('edit', r)"
          />
          <small
            v-if="r.auto && r.autoError"
            class="[flex-basis:100%] text-12 text-warn-ink"
            role="status"
            >{{ c('autoFailedWhy', { why: whyText(r.autoError) }) }}</small
          >
        </li>
      </ul>
    </div>
  </section>
</template>
