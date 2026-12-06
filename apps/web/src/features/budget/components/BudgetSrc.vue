<script setup lang="ts">
import Button from '../../../components/ui/Button.vue'
import OpenLink from '../../../components/ui/OpenLink.vue'
import { t } from '../../../i18n'
import type { ViewCell } from '../viewTypes'

// The strip "월급에서 받는 돈" of the budget screen: the cells, the split slot and the notice slot (BudgetView.vue).
defineProps<{ cells: ViewCell[]; splitLabel: string }>()
const emit = defineEmits<{ action: [index: number] }>()
</script>

<template>
  <section
    data-scard
    class="scard group/scard flex min-w-0 flex-col gap-0! gap-2 overflow-hidden! overflow-visible rounded-card border border-line bg-card p-0! px-4 py-3.5 max-[760px]:p-3"
    :aria-label="t('budget.srcAria')"
    data-testid="budget-src"
  >
    <div
      data-testid="sch"
      data-sch
      class="sch group/sch flex flex-wrap items-baseline justify-between gap-2 px-4.5 pt-3.5 pb-0"
    >
      <h2 class="m-0 text-15 font-bold">{{ t('budget.v.srcTitle') }}</h2>
      <OpenLink
        to="/flow"
        :name="t('mf.title')"
      />
    </div>
    <slot name="notice" />
    <div
      data-bsrc2
      class="group/bsrc2 grid grid-cols-[repeat(auto-fit,_minmax(180px,_1fr))] p-0"
    >
      <div
        class="flex min-w-0 flex-col gap-1 border-l border-l-line px-4.5 py-3.5 first:[border-left:0] max-[760px]:border-t max-[760px]:border-t-line max-[760px]:[border-left:0] max-[760px]:first:[border-top:0]"
        v-for="(c, i) in cells"
        :key="i"
      >
        <span class="text-12 font-semibold text-ink-3">{{ c.label }}</span>
        <span
          data-testid="big"
          class="flex flex-wrap items-center gap-1.5 text-15 font-bold wrap-anywhere tabular-nums"
          :class="[{ 'text-19!': c.big }]"
          >{{ c.value }}
          <Button
            v-if="c.action"
            sm
            kind="ghost"
            icon="pencil"
            :aria-label="c.action.aria"
            data-testid="budget-total"
            @click="emit('action', i)"
            >{{ c.action.label }}</Button
          >
        </span>
        <span
          v-if="c.sub"
          class="text-12 text-ink-3"
          >{{ c.sub }}</span
        >
      </div>
      <div
        class="flex min-w-0 flex-col gap-1 border-l border-l-line px-4.5 py-3.5 first:[border-left:0] max-[760px]:border-t max-[760px]:border-t-line max-[760px]:[border-left:0] max-[760px]:first:[border-top:0]"
      >
        <span class="text-12 font-semibold text-ink-3">{{ splitLabel }}</span>
        <slot name="split" />
      </div>
    </div>
  </section>
</template>
