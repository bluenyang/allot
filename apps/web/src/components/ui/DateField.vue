<script setup lang="ts">
// 날짜 칸 (board 고르기 칸 > 날짜 칸): an input-shaped field that opens a month of days (any date, any year). Sunday in
// the warning ink, Saturday in the send ink, today ringed, the chosen day filled. 오늘 picks today. `clearable` adds
// an × beside the field. Keys: Enter · Space open (focus on the chosen day), Tab moves between days, Esc closes back.
import { computed, nextTick, ref } from 'vue'

import { lang, t } from '../../i18n'
import DatePopup from './DatePopup.vue'
import { dayFull, parseYmd } from './dates'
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
const trig = ref<HTMLButtonElement | null>(null)
const root = ref<HTMLElement | null>(null)
const vid = computed(() => (props.id ? `${props.id}-v` : undefined))
const label = computed(() =>
  parseYmd(model.value)
    ? dayFull(model.value, lang.value)
    : (props.placeholder ?? t('kit.pickDate')),
)
async function toggle() {
  if (open.value) {
    shut()
    return
  }
  open.value = true
  await nextTick()
  const pop = root.value?.querySelector<HTMLElement>('[data-testid="dppop"]')
  if (!pop || !trig.value) return
  place(pop, trig.value)
  ;(
    pop.querySelector<HTMLElement>('[data-ymd][aria-pressed="true"]') ??
    pop.querySelector<HTMLElement>('[data-ymd][data-now]') ??
    pop.querySelector<HTMLElement>('[data-ymd]')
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
</script>

<template>
  <span
    ref="root"
    class="relative flex w-full items-center gap-1.5"
  >
    <button
      data-testid="dptrig"
      :id="id"
      ref="trig"
      class="inline-flex h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-[10px] border border-line bg-card px-3 py-0 text-left text-ink group-data-dlg/dlg:text-15 hover:border-brand aria-[expanded=true]:border-brand"
      type="button"
      :data-value="model ?? ''"
      :aria-labelledby="labelledby ? `${labelledby} ${vid}` : undefined"
      aria-haspopup="dialog"
      :aria-expanded="open ? 'true' : 'false'"
      @click="toggle"
    >
      <Icon
        class="first:h-4 first:w-4 first:text-brand last:h-4 last:w-4 last:text-ink-3!"
        name="calendar"
        :size="16"
      /><b
        :id="vid"
        class="min-w-0 flex-1 overflow-hidden font-medium text-ellipsis whitespace-nowrap tabular-nums"
        >{{ label }}</b
      ><Icon
        class="first:h-4 first:w-4 first:text-brand last:h-4 last:w-4 last:text-ink-3!"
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
      <DatePopup
        :model="model"
        :today="today"
        @pick="pick"
        @shut="shut"
      />
    </template>
  </span>
</template>
