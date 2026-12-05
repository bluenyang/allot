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
    pop.value.querySelector<HTMLElement>('.dpc.on') ??
    pop.value.querySelector<HTMLElement>('.dpc.now') ??
    pop.value.querySelector<HTMLElement>('.dpc')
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
  <span class="dpf">
    <button
      :id="id"
      ref="trig"
      class="dptrig"
      type="button"
      :data-value="model ?? ''"
      :aria-labelledby="labelledby ? `${labelledby} ${vid}` : undefined"
      aria-haspopup="dialog"
      :aria-expanded="open ? 'true' : 'false'"
      @click="toggle"
    >
      <Icon
        name="calendar"
        :size="16"
      /><b
        :id="vid"
        class="num"
        >{{ label }}</b
      ><Icon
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
        class="ddbg"
        @click="open = false"
      />
      <span
        ref="pop"
        class="dppop"
        role="dialog"
        :aria-label="t('kit.pickDate')"
        @keydown="key"
      >
        <span
          class="mphead"
          :data-ym="`${view.y}-${String(view.m).padStart(2, '0')}`"
        >
          <span style="display: inline-flex; gap: 2px">
            <button
              v-tip="t('kit.prevYear')"
              class="mpstep"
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
                style="margin-left: -9px"
              />
            </button>
            <button
              class="mpstep"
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
          <b class="num">{{ head }}</b>
          <span style="display: inline-flex; gap: 2px">
            <button
              class="mpstep"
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
              v-tip="t('kit.nextYear')"
              class="mpstep"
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
                style="margin-left: -9px"
              />
            </button>
          </span>
        </span>
        <span
          class="dpgrid"
          aria-hidden="true"
          ><small
            v-for="w in wds"
            :key="w.w + w.fg"
            :style="{ color: w.fg }"
            >{{ w.w }}</small
          ></span
        >
        <span class="dpgrid">
          <button
            v-for="c in cells"
            :key="c.ymd"
            :class="['dpc', { on: c.on, now: c.now, out: c.out }]"
            type="button"
            :data-ymd="c.ymd"
            tabindex="-1"
            :aria-pressed="c.on ? 'true' : 'false'"
            :aria-label="c.aria"
            :style="{ color: c.fg }"
            @click="pick(c.ymd)"
          >
            {{ c.d }}
          </button>
        </span>
        <span class="mpfoot"
          ><button
            class="btn sm ghost"
            type="button"
            style="padding: 0 6px; color: var(--brand); font-weight: 700"
            @click="pick(today)"
          >
            {{ t('kit.today') }}</button
          ><span class="hint">{{ t('kit.anyDate') }}</span></span
        >
      </span>
    </template>
  </span>
</template>
