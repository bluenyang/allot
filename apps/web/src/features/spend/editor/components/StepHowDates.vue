<script setup lang="ts">
import { toRefs } from 'vue'

import DateField from '../../../../components/ui/DateField.vue'
import HelpButton from '../../../../components/ui/HelpButton.vue'
import Note from '../../../../components/ui/Note.vue'
import RatioBar from '../../../../components/ui/RatioBar.vue'
import { t } from '../../../../i18n'
import { fmtMoney } from '../../../../lib/display'
import { md } from '../constants'
import { useSpendForm } from '../useSpendEditor'

const f = useSpendForm()
const { customDates, isBuf, customRound, billDate, first, refill, firstLabel, gauge, gaugeParts } =
  toRefs(f)
const { today, setDate } = f
</script>

<template>
  <template v-if="isBuf">
    <div
      data-testid="field"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        id="sp-refill-l"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('spending.ed.refillFrom') }}
        <HelpButton :text="t('spending.ed.refillTip', { date: md(billDate) })"
      /></span>
      <DateField
        id="sp-refill"
        v-model="refill"
        labelledby="sp-refill-l"
        :today="today"
      />
    </div>
    <div
      v-if="gauge"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
      data-testid="sp-gauge"
    >
      <span
        data-testid="field-label"
        class="m-0 block text-13 font-semibold text-label"
        >{{
          t('spending.ed.gaugeUse', {
            buffer: fmtMoney(gauge.buffer),
            use: fmtMoney(gauge.use),
          })
        }}</span
      >
      <RatioBar
        :parts="gaugeParts"
        :label="
          t('spending.ed.gaugeUse', {
            buffer: fmtMoney(gauge.buffer),
            use: fmtMoney(gauge.use),
          })
        "
      />
      <Note
        v-if="gauge.short"
        warn
        role="status"
        data-testid="sp-short"
        >{{ t('spending.ed.gaugeShort', { amount: fmtMoney(gauge.short) }) }}</Note
      >
      <span
        v-else
        class="m-0 text-13 leading-[1.45] text-ink-3"
        >{{ t('spending.ed.gaugeLeft') }} <b class="tabular-nums">{{ fmtMoney(gauge.left) }}</b> ·
        {{
          t('spending.ed.gaugeBack', {
            until: gauge.until,
            each: fmtMoney(gauge.each),
            buffer: fmtMoney(gauge.buffer),
          })
        }}</span
      >
    </div>
  </template>
  <template v-else-if="customRound">
    <div
      data-testid="field"
      v-for="(d, i) in customDates"
      :key="i"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        :id="`sp-d${i}-l`"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('spending.ed.roundDate', { no: i + 1 }) }}</span
      >
      <DateField
        :id="`sp-d${i}`"
        :model-value="d"
        :labelledby="`sp-d${i}-l`"
        :today="today"
        @update:model-value="(v: string) => setDate(i, v)"
      />
    </div>
  </template>
  <div
    data-testid="field"
    v-else
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <span
      data-testid="field-label"
      id="sp-first-l"
      class="m-0 block text-13 font-semibold text-label"
      >{{ firstLabel }}</span
    >
    <DateField
      id="sp-first"
      v-model="first"
      labelledby="sp-first-l"
      :today="today"
    />
  </div>
</template>
