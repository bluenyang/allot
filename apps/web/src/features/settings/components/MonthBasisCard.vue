<script setup lang="ts">
import Dropdown from '../../../components/ui/Dropdown.vue'
import Field from '../../../components/ui/Field.vue'
import HelpButton from '../../../components/ui/HelpButton.vue'
import ReadValue from '../../../components/ui/ReadValue.vue'
import Seg from '../../../components/ui/Seg.vue'
import { g } from '../text'
import { useMonthBasis, type MonthAsk } from '../useMonthBasis'

// 달의 기준: basis, card, naming, this month's line; a pick is asked first (the parent shows the dialog)
const ask = defineModel<MonthAsk | null>('ask', { required: true })
const { BASES, NAMINGS, mbBasis, mbNaming, mbCardId, mbCardOpts, mbCardNote, mbNow, mbAuto } =
  useMonthBasis(ask)
</script>

<template>
  <section
    data-scard
    class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    aria-labelledby="g-month"
    data-testid="month-basis"
  >
    <div
      data-testid="sch"
      data-sch
      class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
    >
      <h2
        class="m-0 text-15 font-bold"
        id="g-month"
      >
        {{ g('monthBasis') }}<HelpButton :text="g('monthBasisDesc')" />
      </h2>
    </div>
    <div
      data-testid="field"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-1.5"
    >
      <span
        data-testid="field-label"
        id="g-mbasis"
        class="m-0 block text-12 font-semibold text-label"
        >{{ g('monthBasis') }}</span
      ><Seg
        v-model="mbBasis"
        :items="BASES"
        labelledby="g-mbasis"
      /><span class="text-12 text-ink-3">{{ g(`monthBasisHint.${mbBasis}`) }}</span>
    </div>
    <Field
      v-if="mbBasis === 'card'"
      v-slot="{ id, lid }"
      :label="g('monthCard')"
      as-button
    >
      <Dropdown
        :id="id"
        v-model="mbCardId"
        :options="mbCardOpts"
        :title="g('monthCard')"
        full
        :labelledby="lid"
        data-testid="month-card"
      />
      <span
        v-if="mbCardNote"
        class="text-12 text-ink-3"
        data-testid="month-card-note"
        >{{ mbCardNote }}</span
      >
    </Field>
    <div
      data-testid="field"
      v-if="mbBasis !== 'calendar'"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-1.5"
    >
      <span
        data-testid="field-label"
        id="g-mname"
        class="m-0 block text-12 font-semibold text-label"
        >{{ g('monthNaming') }}</span
      ><Seg
        v-model="mbNaming"
        :items="NAMINGS"
        labelledby="g-mname"
      />
      <span class="text-12 text-ink-3">{{ g('monthNamingHint') }}</span
      ><span
        v-if="mbAuto"
        class="text-12 text-ink-3"
        data-testid="month-naming-auto"
        >{{ mbAuto }}</span
      >
    </div>
    <ReadValue
      class="tabular-nums"
      data-testid="month-preview"
      >{{ g('monthPreview', { month: mbNow }) }}</ReadValue
    >
  </section>
</template>
