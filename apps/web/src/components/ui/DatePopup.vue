<script setup lang="ts">
// The month of days a date field opens: the year and month steps, the weekday row and 42 days (see DateField.vue).
import { computed, ref } from 'vue'

import { lang, t } from '../../i18n'
import { vTip } from '../../lib/tooltip'
import { dayFull, monthDays, parseYmd } from './dates'
import Icon from './Icon.vue'

const props = defineProps<{ model: string; today: string }>()
const emit = defineEmits<{ pick: [ymd: string]; shut: [] }>()
const start = parseYmd(props.model) ?? parseYmd(props.today)!
const view = ref({ y: start.y, m: start.m })
const head = computed(() =>
  lang.value === 'en'
    ? new Date(Date.UTC(view.value.y, view.value.m - 1, 1)).toLocaleString('en-US', {
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : `${view.value.y}년 ${view.value.m}월`,
)
const wds = computed(() =>
  t('kit.weekdays')
    .split('')
    .map((w, i) => ({
      w,
      fg: i === 0 ? 'text-warn-ink' : i === 6 ? 'text-send-ink' : 'text-ink-3',
    })),
)
const cells = computed(() =>
  monthDays(view.value.y, view.value.m).map((c) => ({
    ...c,
    on: c.ymd === props.model,
    now: c.ymd === props.today,
    fg: c.wd === 0 ? 'text-warn-ink' : c.wd === 6 ? 'text-send-ink' : 'text-ink',
    aria: dayFull(c.ymd, lang.value) + (c.ymd === props.today ? `, ${t('kit.today')}` : ''),
  })),
)
const setView = (y: number, m: number) => {
  const i = y * 12 + m - 1
  view.value = { y: Math.floor(i / 12), m: (i % 12) + 1 }
}
function key(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    emit('shut')
  }
}
</script>

<template>
  <span
    data-testid="dppop"
    class="fixed z-41 flex w-75 flex-col gap-1.5 rounded-[12px] border border-line bg-card p-3 shadow-[0_12px_32px_var(--sh-16)]"
    role="dialog"
    :aria-label="t('kit.pickDate')"
    @keydown="key"
  >
    <span
      data-testid="mphead"
      class="flex items-center justify-between"
      :data-ym="`${view.y}-${String(view.m).padStart(2, '0')}`"
    >
      <span class="inline-flex gap-0.5">
        <button
          data-testid="mpstep"
          v-tip="t('kit.prevYear')"
          class="inline-grid h-8.5 w-8.5 cursor-pointer place-items-center rounded-[7px] border-0 bg-transparent text-ink-2 hover:bg-hover-2 hover:text-ink"
          type="button"
          :aria-label="t('kit.prevYear')"
          @click="setView(view.y - 1, view.m)"
        >
          <Icon
            name="chev-l"
            :size="14"
          /><Icon
            name="chev-l"
            :size="14"
            class="-ml-2.25!"
          />
        </button>
        <button
          data-testid="mpstep"
          class="inline-grid h-8.5 w-8.5 cursor-pointer place-items-center rounded-[7px] border-0 bg-transparent text-ink-2 hover:bg-hover-2 hover:text-ink"
          type="button"
          :aria-label="t('kit.prevMonth')"
          @click="setView(view.y, view.m - 1)"
        >
          <Icon
            name="chev-l"
            :size="16"
          />
        </button>
      </span>
      <b class="text-16 font-extrabold tabular-nums">{{ head }}</b>
      <span class="inline-flex gap-0.5">
        <button
          data-testid="mpstep"
          class="inline-grid h-8.5 w-8.5 cursor-pointer place-items-center rounded-[7px] border-0 bg-transparent text-ink-2 hover:bg-hover-2 hover:text-ink"
          type="button"
          :aria-label="t('kit.nextMonth')"
          @click="setView(view.y, view.m + 1)"
        >
          <Icon
            name="chev-r"
            :size="16"
          />
        </button>
        <button
          data-testid="mpstep"
          v-tip="t('kit.nextYear')"
          class="inline-grid h-8.5 w-8.5 cursor-pointer place-items-center rounded-[7px] border-0 bg-transparent text-ink-2 hover:bg-hover-2 hover:text-ink"
          type="button"
          :aria-label="t('kit.nextYear')"
          @click="setView(view.y + 1, view.m)"
        >
          <Icon
            name="chev-r"
            :size="14"
          /><Icon
            name="chev-r"
            :size="14"
            class="-ml-2.25!"
          />
        </button>
      </span>
    </span>
    <span
      class="grid grid-cols-[repeat(7,_minmax(0,_1fr))] gap-0.5 text-center"
      aria-hidden="true"
      ><small
        :class="w.fg"
        class="text-11 leading-5 font-bold"
        v-for="w in wds"
        :key="w.w + w.fg"
        >{{ w.w }}</small
      ></span
    >
    <span class="grid grid-cols-[repeat(7,_minmax(0,_1fr))] gap-0.5 text-center">
      <button
        class="h-9 cursor-pointer rounded-[8px] border border-transparent bg-transparent text-14 font-semibold tabular-nums hover:bg-hover-2 hover:outline-none focus:bg-hover-2 focus:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--brand)]"
        v-for="c in cells"
        :key="c.ymd"
        :class="[
          {
            'on bg-brand! text-on-brand!': c.on,
            'now border! border-brand!': c.now,
            'opacity-45': c.out,
          },
          c.fg,
        ]"
        type="button"
        :data-ymd="c.ymd"
        :data-now="c.now ? '' : undefined"
        tabindex="-1"
        :aria-pressed="c.on ? 'true' : 'false'"
        :aria-label="c.aria"
        @click="emit('pick', c.ymd)"
      >
        {{ c.d }}
      </button>
    </span>
    <span
      data-testid="mpfoot"
      class="flex items-center justify-between gap-2 border-t border-t-pale pt-2 text-12 text-ink-3"
      ><button
        class="sm inline-flex h-8.5 items-center justify-center gap-1.5 rounded-[8px] border border-transparent bg-transparent px-1.5! px-3 py-0 py-0! text-13 font-bold! font-medium whitespace-nowrap text-brand! text-ink-2 no-underline group-data-dlg/dlg:h-10 group-data-dlg/dlg:px-4 group-data-dlg/dlg:py-0 group-data-dlg/dlg:text-14 hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50"
        type="button"
        @click="emit('pick', today)"
      >
        {{ t('kit.today') }}</button
      ><span
        class="text-12 text-ink-3 group-data-dlg/dlg:text-13 group-data-fld/fld:group-data-dlg/dlg:m-0 group-data-fld/fld:group-data-dlg/dlg:leading-[1.45]"
        >{{ t('kit.anyDate') }}</span
      ></span
    >
  </span>
</template>
