<script setup lang="ts">
import Button from '../../../components/ui/Button.vue'
import LedgerRow from '../../../components/ui/LedgerRow.vue'
import { calTone } from '../calendar'
import { useEventsPage } from '../context'
import { v } from '../labels'
import { amountOf, dayText, subOf, toneOf } from '../useCalendarModel'

const { cal, ed } = useEventsPage()
const { selected, dayEvents, totals, monthName } = cal
const { open, canOpen, adding } = ed
</script>

<template>
  <aside
    data-paside
    class="flex min-w-0 [flex:0_0_340px] flex-col gap-4"
    :aria-label="dayText(selected)"
  >
    <section
      data-evday
      data-scard
      class="scard group/evday group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:hidden! max-[760px]:p-3"
      data-testid="events-day"
    >
      <h2 class="m-0 m-0! text-15 text-17! font-bold">
        {{ dayText(selected) }}
      </h2>
      <p
        v-if="!dayEvents.length"
        class="m-0 text-12 text-ink-3"
      >
        {{ v('dayEmpty') }}
      </p>
      <LedgerRow
        v-for="(e, i) in dayEvents"
        :key="i"
        :name="e.name ?? e.title"
        :sub="subOf(e)"
        :amount="amountOf(e)"
        :tone="toneOf(calTone(e.kind))"
        :pick="canOpen(e)"
        :label="v('open', { name: e.name ?? e.title })"
        @pick="open(e)"
      />
      <Button
        sm
        icon="plus"
        class="mt-1.5! self-start!"
        @click="adding = true"
        >{{ v('dayAdd') }}</Button
      >
    </section>
    <section
      data-scard
      class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:hidden! max-[760px]:p-3"
      data-testid="events-totals"
    >
      <div
        data-testid="sch"
        data-sch
        class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <h2 class="m-0 text-15 font-bold">{{ v('totals', { month: monthName }) }}</h2>
        <span class="text-12 text-ink-3">{{ v('totalsHint') }}</span>
      </div>
      <dl
        class="m-0 grid grid-cols-[auto_1fr] gap-x-3.5 gap-y-2 rounded-[10px] p-0 text-13 [background:none]"
      >
        <template
          v-for="r in totals"
          :key="r.k"
          ><dt class="text-ink-3">{{ r.k }}</dt>
          <dd
            :class="r.c"
            class="m-0 text-right font-bold wrap-anywhere tabular-nums"
          >
            {{ r.v }}
          </dd></template
        >
      </dl>
    </section>
  </aside>
</template>
