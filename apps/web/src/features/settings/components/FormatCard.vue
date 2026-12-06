<script setup lang="ts">
import HelpButton from '../../../components/ui/HelpButton.vue'
import Seg from '../../../components/ui/Seg.vue'
import { t } from '../../../i18n'
import { dateText, money, moneyClass } from '../../../lib/format'
import { store } from '../../../lib/store'
import { g } from '../text'
import { unitName, useFormatPrefs } from '../useFormatPrefs'

// 표시 형식: date, unit, negative (a choice saves) and the live preview of the coming payments
const {
  DATES,
  UNITS,
  NEGS,
  dateFormat,
  amountUnit,
  negative,
  fmt,
  preview,
  previewTotal,
  monthName,
} = useFormatPrefs()
</script>

<template>
  <section
    data-scard
    class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    data-testid="set-format"
  >
    <div
      data-testid="sch"
      data-sch
      class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
    >
      <h2 class="m-0 text-15 font-bold">
        {{ g('sectionFormat') }}<HelpButton :text="t('settings.d22.formatHint')" />
      </h2>
    </div>
    <div
      class="grid grid-cols-[minmax(0,_1fr)_minmax(0,_1fr)] items-start gap-4 max-[760px]:grid-cols-[1fr]"
    >
      <div class="flex min-w-0 flex-col gap-3.5">
        <div
          data-testid="field"
          data-fld
          class="group/fld flex min-w-0 flex-col gap-1.5"
        >
          <span
            data-testid="field-label"
            id="g-date"
            class="m-0 block text-12 font-semibold text-label"
            >{{ g('dateFormat') }}</span
          ><Seg
            v-model="dateFormat"
            class="flex-wrap! font-['IBM_Plex_Mono',_monospace]"
            :items="DATES"
            labelledby="g-date"
          /><span class="text-12 text-ink-3">{{ g('dateFormatDesc') }}</span>
        </div>
        <div
          data-testid="field"
          data-fld
          class="group/fld flex min-w-0 flex-col gap-1.5"
        >
          <span
            data-testid="field-label"
            id="g-unit"
            class="m-0 block text-12 font-semibold text-label"
            >{{ g('amountUnit') }}</span
          ><Seg
            class="flex-wrap!"
            v-model="amountUnit"
            :items="UNITS"
            labelledby="g-unit"
          /><span class="text-12 text-ink-3">{{ g('amountUnitDesc') }}</span>
        </div>
        <div
          data-testid="field"
          data-fld
          class="group/fld flex min-w-0 flex-col gap-1.5"
        >
          <span
            data-testid="field-label"
            id="g-neg"
            class="m-0 block text-12 font-semibold text-label"
            >{{ g('negative') }}</span
          ><Seg
            class="flex-wrap!"
            v-model="negative"
            :items="NEGS"
            labelledby="g-neg"
          /><span class="text-12 text-ink-3">{{ g('negativeDesc') }}</span>
        </div>
      </div>
      <div
        class="min-w-0 overflow-hidden rounded-[10px] border border-line"
        role="group"
        :aria-label="g('preview')"
      >
        <div class="flex flex-wrap items-baseline justify-between gap-1.5 px-3.5 pt-3 pb-2">
          <b class="text-13">{{ g('previewTitle2') }}</b
          ><span class="text-12 text-ink-3">{{
            g('previewUnit2', { month: monthName, unit: unitName(store.preferences.amountUnit) })
          }}</span>
        </div>
        <table class="tbl w-full border-collapse text-13">
          <thead>
            <tr>
              <th
                class="border-b border-b-line px-3.5! py-2! text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                scope="col"
              >
                {{ g('colDate') }}
              </th>
              <th
                class="border-b border-b-line px-3.5! py-2! text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                scope="col"
              >
                {{ g('colWhat') }}
              </th>
              <th
                scope="col"
                class="r border-b border-b-line px-3.5! py-2! text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
              >
                {{ g('colAmount') }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="p in preview"
              :key="p.sub.id + p.date.getTime()"
            >
              <td
                class="border-b border-b-pale px-3.5! py-2! align-middle font-['IBM_Plex_Mono',_monospace] text-12 whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
              >
                {{ dateText(p.date, fmt) }}
              </td>
              <td
                class="border-b border-b-pale px-3.5! py-2! align-middle first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
              >
                <b>{{ p.sub.name }}</b> <small class="text-12 text-ink-3">{{ p.sub.plan }}</small>
              </td>
              <td
                class="r border-b border-b-pale px-3.5! py-2! text-right align-middle tabular-nums first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                :class="moneyClass(-p.krw, fmt)"
              >
                {{ money(-p.krw, fmt) }}
              </td>
            </tr>
            <tr v-if="!preview.length">
              <td
                colspan="3"
                class="border-b border-b-pale px-3.5! py-2! align-middle text-12 text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
              >
                {{ g('noPayments') }}
              </td>
            </tr>
            <tr>
              <td
                class="px-3.5! py-2! align-middle font-bold [border-bottom:0] first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                colspan="2"
              >
                {{ g('total') }}
              </td>
              <td
                class="r px-3.5! py-2! text-right align-middle font-bold tabular-nums [border-bottom:0] first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                :class="moneyClass(-previewTotal, fmt)"
              >
                {{ money(-previewTotal, fmt) }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>
