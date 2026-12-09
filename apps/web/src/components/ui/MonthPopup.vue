<script setup lang="ts">
// The year a month picker opens: ‹ the year › over 4×3 months and a foot (이번 달, 지우기, the caller's legend).
import { computed, ref } from 'vue'

import { lang, t } from '../../i18n'
import Icon from './Icon.vue'
import { type MonthBand, monthCells } from './month-picker'

const props = defineProps<{
  model: string
  shown: string
  now: string
  field?: boolean
  clearable?: boolean
  band?: (ym: string) => MonthBand | undefined
  changed?: (ym: string) => boolean
}>()
const emit = defineEmits<{ go: [ym: string] }>()
const year = ref(Number(props.shown.slice(0, 4)))
const cells = computed(() => monthCells({ ...props, year: year.value }))
</script>

<template>
  <span
    data-testid="mppop"
    class="absolute top-[calc(100%_+_6px)] left-0 z-41 flex w-78 flex-col gap-2 rounded-[12px] border border-line bg-card p-3 shadow-[0_12px_32px_var(--sh-16)] group-data-dlg/dlg:fixed group-data-r/mp:right-0 group-data-r/mp:left-auto"
    role="dialog"
    :aria-label="t('kit.pickMonth')"
  >
    <span
      data-testid="mphead"
      class="flex items-center justify-between"
      :data-year="year"
    >
      <button
        data-testid="mpstep"
        class="inline-grid h-8.5 w-8.5 cursor-pointer place-items-center rounded-[7px] border-0 bg-transparent text-ink-2 group-data-sm/mp:h-7 group-data-sm/mp:w-7 hover:bg-hover-2 hover:text-ink"
        type="button"
        :aria-label="t('kit.prevYear')"
        @click="year--"
      >
        <Icon
          name="chev-l"
          :size="16"
        />
      </button>
      <b class="text-16 font-extrabold tabular-nums">{{ lang === 'en' ? year : `${year}년` }}</b>
      <button
        data-testid="mpstep"
        class="inline-grid h-8.5 w-8.5 cursor-pointer place-items-center rounded-[7px] border-0 bg-transparent text-ink-2 group-data-sm/mp:h-7 group-data-sm/mp:w-7 hover:bg-hover-2 hover:text-ink"
        type="button"
        :aria-label="t('kit.nextYear')"
        @click="year++"
      >
        <Icon
          name="chev-r"
          :size="16"
        />
      </button>
    </span>
    <span class="grid grid-cols-[repeat(4,_minmax(0,_1fr))] gap-1.5">
      <button
        class="relative flex h-14 cursor-pointer flex-col items-center justify-center gap-0.25 overflow-hidden rounded-[9px] border border-transparent bg-transparent text-15 font-semibold text-ink hover:bg-hover-2"
        v-for="c in cells"
        :key="c.ym"
        :class="[
          'group/mpc',
          {
            'bg-brand! font-bold! text-on-brand!': c.on,
            'border! border-brand!': c.isNow,
          },
        ]"
        type="button"
        :data-ym="c.ym"
        :aria-pressed="c.on ? 'true' : 'false'"
        :aria-label="c.aria"
        @click="emit('go', c.ym)"
      >
        <span>{{ c.label }}</span
        ><small
          :class="c.nfg"
          class="min-h-3.5 text-11 leading-3.5 font-bold group-aria-pressed/mpc:text-on-brand!"
          >{{ c.note }}</small
        ><i
          class="absolute right-2.5 bottom-1.25 left-2.5 h-0.75 rounded-[2px] group-aria-pressed/mpc:opacity-75"
          :class="c.band"
        />
      </button>
    </span>
    <span
      data-testid="mpfoot"
      class="flex items-center justify-between gap-2 border-t border-t-pale pt-2 text-12 text-ink-3"
    >
      <button
        class="sm inline-flex h-8.5 items-center justify-center gap-1.5 rounded-[8px] border border-transparent bg-transparent px-1.5! px-3 py-0 py-0! text-13 font-bold! font-medium whitespace-nowrap text-brand! text-ink-2 no-underline group-data-dlg/dlg:h-10 group-data-dlg/dlg:px-4 group-data-dlg/dlg:py-0 group-data-dlg/dlg:text-14 hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50"
        type="button"
        @click="emit('go', now)"
      >
        {{ t('kit.thisMonth') }}
      </button>
      <button
        v-if="clearable && model"
        class="sm inline-flex h-8.5 items-center justify-center gap-1.5 rounded-[8px] border border-transparent bg-transparent px-1.5! px-3 py-0 py-0! text-13 font-medium whitespace-nowrap text-ink-2 no-underline group-data-dlg/dlg:h-10 group-data-dlg/dlg:px-4 group-data-dlg/dlg:py-0 group-data-dlg/dlg:text-14 hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50"
        type="button"
        @click="emit('go', '')"
      >
        {{ t('kit.clear') }}
      </button>
      <slot name="legend" />
    </span>
  </span>
</template>
