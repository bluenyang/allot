<script setup lang="ts">
import LedgerRow from '../../../components/ui/LedgerRow.vue'
import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { eventKindLabel } from '../../../lib/labels'
import { calTone, kindLabel } from '../calendar'
import { useEventsPage } from '../context'
import { stateLabel, v } from '../labels'
import { amountOf, leadOf, subOf, toneOf } from '../useCalendarModel'

const { today, cal, ed } = useEventsPage()
const { monthEvents, plans, agendaTitle, subsLabel, subTotal } = cal
const { open, canOpen, evEd } = ed
</script>

<template>
  <section
    data-evday
    data-scard
    class="group/evday group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    :aria-label="agendaTitle"
    data-testid="events-agenda"
  >
    <div
      data-testid="sch"
      data-sch
      class="group/sch flex flex-wrap items-baseline justify-between gap-2"
    >
      <h2 class="m-0 text-15 font-bold">{{ agendaTitle }}</h2>
      <span class="text-12 text-ink-3 tabular-nums">{{
        t('timeline.agendaCount', { n: monthEvents.length + plans.length })
      }}</span>
    </div>
    <template v-if="plans.length">
      <div
        class="flex items-center justify-between gap-2 px-0 py-1.5 text-12 font-semibold text-ink-3"
        aria-hidden="true"
      >
        {{ t('timeline.agendaPlans') }}
      </div>
      <div
        data-testid="evrow"
        class="flex items-center gap-2.5 border-t border-t-line"
        v-for="p in plans"
        :key="p.id"
        :class="{ 'opacity-60': p.state === 'done' }"
        data-evrow
        data-kind="plan"
      >
        <LedgerRow
          :lead="t('timeline.planWhole')"
          :name="p.title"
          :sub="stateLabel(p.state)"
          :chip="{ text: eventKindLabel(p.kind) }"
          pick
          :label="t('common.editLabel', { name: p.title })"
          @pick="evEd = p"
        />
      </div>
    </template>
    <div
      data-testid="evrow"
      class="flex items-center gap-2.5 border-t border-t-line"
      v-for="(e, i) in monthEvents"
      :key="i"
      :class="{ 'opacity-60': e.date < today }"
      data-evrow
      :data-kind="e.kind"
    >
      <LedgerRow
        :lead="leadOf(e.date)"
        :name="e.name ?? e.title"
        :sub="subOf(e)"
        :chip="e.kind === 'holiday' ? { text: kindLabel('holiday') } : undefined"
        :amount="amountOf(e)"
        :tone="toneOf(calTone(e.kind))"
        :pick="canOpen(e)"
        :label="v('open', { name: e.name ?? e.title })"
        @pick="open(e)"
      />
    </div>
    <p
      v-if="!monthEvents.length && !plans.length"
      class="m-0 text-12 text-ink-3"
    >
      {{ t('timeline.agendaEmpty') }}
    </p>
    <div class="flex items-center justify-between gap-2 border-t border-t-line pt-2.5 text-13">
      <span class="text-ink-3">{{ subsLabel }}</span
      ><b class="tabular-nums">{{ fmtMoney(subTotal) }}</b>
    </div>
  </section>
</template>
