<script setup lang="ts">
// 날짜 칸 (board 고르기 칸 > 날짜 칸): an input-shaped field that opens a month of days (any date, any year). Sunday in
// the warning ink, Saturday in the send ink, today ringed, the chosen day filled. 오늘 picks today. `clearable` adds
// an × beside the field. Keys: Enter · Space open (focus on the chosen day), Tab moves between days, Esc closes back.
import { computed, nextTick, ref } from 'vue'

import { lang, t } from '../../i18n'
import { vTip } from '../../lib/tooltip'
import { dayFull, monthDays, parseYmd } from './dates'
import { place } from './float'
import Icon from './Icon.vue'
import IconButton from './IconButton.vue'

const props = defineProps<{
  today: string
  id?: string
  labelledby?: string
  placeholder?: string
  clearable?: boolean
}>()
const model = defineModel<string>({ required: true })
const open = ref(false)
const view = ref({ y: 0, m: 0 })
const trig = ref<HTMLButtonElement | null>(null)
const pop = ref<HTMLElement | null>(null)
const vid = computed(() => (props.id ? `${props.id}-v` : undefined))
const label = computed(() =>
  parseYmd(model.value)
    ? dayFull(model.value, lang.value)
    : (props.placeholder ?? t('kit.pickDate')),
)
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
      fg: i === 0 ? 'var(--warn-ink)' : i === 6 ? 'var(--send-ink)' : 'var(--ink-3)',
    })),
)
const cells = computed(() =>
  monthDays(view.value.y, view.value.m).map((c) => ({
    ...c,
    on: c.ymd === model.value,
    now: c.ymd === props.today,
    fg: c.wd === 0 ? 'var(--warn-ink)' : c.wd === 6 ? 'var(--send-ink)' : 'var(--ink)',
    aria: dayFull(c.ymd, lang.value) + (c.ymd === props.today ? `, ${t('kit.today')}` : ''),
  })),
)
const setView = (y: number, m: number) => {
  const i = y * 12 + m - 1
  view.value = { y: Math.floor(i / 12), m: (i % 12) + 1 }
}

async function toggle() {
  if (open.value) {
    shut()
    return
  }
  const v = parseYmd(model.value) ?? parseYmd(props.today)!
  view.value = { y: v.y, m: v.m }
  open.value = true
  await nextTick()
  if (!pop.value || !trig.value) return
  place(pop.value, trig.value)
  ;(
    pop.value.querySelector<HTMLElement>('[data-ymd][aria-pressed="true"]') ??
    pop.value.querySelector<HTMLElement>('[data-ymd][data-now]') ??
    pop.value.querySelector<HTMLElement>('[data-ymd]')
  )?.focus({ preventScroll: true })
}
function shut() {
  open.value = false
  void nextTick(() => trig.value?.focus())
}
function pick(ymd: string) {
  model.value = ymd
  shut()
}
function key(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    shut()
  }
}
</script>

<template>
  <span class="relative flex w-full items-center gap-1.5">
    <button
      data-testid="dptrig"
      :id="id"
      ref="trig"
      class="inline-flex h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-[10px] border border-line bg-card px-3 py-0 text-left text-ink hover:border-brand aria-[expanded=true]:border-brand [.dlg_&]:text-15"
      type="button"
      :data-value="model ?? ''"
      :aria-labelledby="labelledby ? `${labelledby} ${vid}` : undefined"
      aria-haspopup="dialog"
      :aria-expanded="open ? 'true' : 'false'"
      @click="toggle"
    >
      <Icon
        class="first:text-brand first:w-4 first:h-4 last:text-ink-3! last:w-4 last:h-4"
        name="calendar"
        :size="16"
      /><b
        :id="vid"
        class="min-w-0 flex-1 overflow-hidden font-medium text-ellipsis whitespace-nowrap tabular-nums"
        >{{ label }}</b
      ><Icon
        class="first:text-brand first:w-4 first:h-4 last:text-ink-3! last:w-4 last:h-4"
        name="chev-d"
        :size="16"
      />
    </button>
    <IconButton
      v-if="clearable && model"
      icon="x"
      sm
      :label="t('kit.clearDate')"
      @click="model = ''"
    />
    <template v-if="open">
      <span
        class="fixed inset-0 z-40"
        @click="open = false"
      />
      <span
        data-testid="dppop"
        ref="pop"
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
            class="text-11 leading-5 font-bold"
            v-for="w in wds"
            :key="w.w + w.fg"
            :style="{ color: w.fg }"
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
            ]"
            type="button"
            :data-ymd="c.ymd"
            :data-now="c.now ? '' : undefined"
            tabindex="-1"
            :aria-pressed="c.on ? 'true' : 'false'"
            :aria-label="c.aria"
            :style="{ color: c.fg }"
            @click="pick(c.ymd)"
          >
            {{ c.d }}
          </button>
        </span>
        <span
          data-testid="mpfoot"
          class="flex items-center justify-between gap-2 border-t border-t-pale pt-2 text-12 text-ink-3"
          ><button
            class="sm inline-flex h-8.5 items-center justify-center gap-1.5 rounded-[8px] border border-transparent bg-transparent px-1.5! px-3 py-0 py-0! text-13 font-bold! font-medium whitespace-nowrap text-brand! text-ink-2 no-underline hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50 [.dlg_&]:h-10 [.dlg_&]:px-4 [.dlg_&]:py-0 [.dlg_&]:text-14"
            type="button"
            @click="pick(today)"
          >
            {{ t('kit.today') }}</button
          ><span
            class="text-12 text-ink-3 [.dlg_&]:text-13 [.dlg_.fld_&]:m-0 [.dlg_.fld_&]:leading-[1.45]"
            >{{ t('kit.anyDate') }}</span
          ></span
        >
      </span>
    </template>
  </span>
</template>
