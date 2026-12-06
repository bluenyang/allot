<script setup lang="ts">
// 달 고르기 (board 고르기 칸 > 달 고르기 · 날짜 칸): ‹ the month › and 이번 달로 (always in the same place, faint when
// this month is shown). The month opens a year of 4×3 months: 지금 marks this month, a band under a month shows the
// phase it belongs to (`band`), 바뀜 a month that changes something (`changed`). Any month, no end.
// `sm`: the small one of a tool row ("2026. 11"); `field`: a month used as an input (may be empty: `placeholder`,
// `clearable`; no bands; in `.fmp`). In a dialog the year floats over the dialog (fixed, `group-data-dlg/dlg:fixed`).
import { computed, nextTick, ref } from 'vue'

import { lang, t } from '../../i18n'
import { vTip } from '../../lib/tooltip'
import { addMonths, monthFull, monthShortNum, parseYm } from './dates'
import Icon from './Icon.vue'
import { type MonthBand as Band, placeYear } from './month-picker'
import MonthPopup from './MonthPopup.vue'

export type MonthBand = Band

const props = defineProps<{
  now: string
  sm?: boolean
  field?: boolean
  right?: boolean
  placeholder?: string
  clearable?: boolean
  group?: string
  band?: (ym: string) => MonthBand | undefined
  changed?: (ym: string) => boolean
}>()
const model = defineModel<string>({ required: true })
const open = ref(false)
const root = ref<HTMLElement | null>(null)
const trig = ref<HTMLButtonElement | null>(null)
const shown = computed(() => (parseYm(model.value) ? model.value : props.now))
const label = computed(() => {
  if (!parseYm(model.value)) return props.placeholder ?? t('kit.pickMonth')
  if (props.sm) return monthShortNum(model.value)
  return (
    monthFull(model.value, lang.value) +
    (model.value === props.now && !props.field ? ` · ${t('kit.now')}` : '')
  )
})
// faint on this month, and on an empty field (it shows this month's place)
const atNow = computed(() => shown.value === props.now)
async function toggle() {
  if (open.value) {
    open.value = false
    return
  }
  open.value = true
  await nextTick()
  const p = root.value?.querySelector<HTMLElement>('[data-testid="mppop"]')
  const box = root.value?.querySelector<HTMLElement>('[role="group"]')
  if (p && box && root.value?.closest('[role="dialog"]')) placeYear(p, box)
}
function go(ym: string) {
  model.value = ym
  open.value = false
}
function esc(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !open.value) return
  e.preventDefault()
  e.stopPropagation()
  open.value = false
  trig.value?.focus()
}
</script>

<template>
  <component
    class="max-[760px]:[&:is(span)]:has-[[data-mp]]:[[data-phm]>&]:flex max-[760px]:[&:is(span)]:has-[[data-mp]]:[[data-phm]>&]:min-w-0 max-[760px]:[&:is(span)]:has-[[data-mp]]:[[data-phm]>&]:[flex:1_1_auto]"
    :is="field ? 'div' : 'span'"
    :class="{ 'flex flex-wrap items-center gap-1.5': field }"
    ><span
      class="group/mp relative inline-flex max-[760px]:group-data-phm/phm:flex max-[760px]:group-data-phm/phm:min-w-0 max-[760px]:group-data-phm/phm:[flex:1_1_auto]"
      ref="root"
      data-mp
      :data-sm="sm ? '' : undefined"
      :data-r="right ? '' : undefined"
      @keydown="esc"
    >
      <span
        class="inline-flex items-center gap-0.5 rounded-[10px] border border-line bg-card p-0.75 group-data-dlg/dlg:h-11 group-data-dlg/dlg:p-1 max-[760px]:group-data-phm/phm:min-w-0 max-[760px]:group-data-phm/phm:flex-1"
        role="group"
        :aria-label="group ?? t('kit.month')"
      >
        <button
          data-testid="mpstep"
          class="inline-grid h-8.5 w-8.5 cursor-pointer place-items-center rounded-[7px] border-0 bg-transparent text-ink-2 group-data-sm/mp:h-7 group-data-sm/mp:w-7 hover:bg-hover-2 hover:text-ink"
          type="button"
          :aria-label="t('kit.prevMonth')"
          @click="go(addMonths(shown, -1))"
        >
          <Icon
            name="chev-l"
            :size="16"
          />
        </button>
        <button
          data-testid="mptrig"
          ref="trig"
          data-mptrig
          class="inline-flex h-8.5 min-w-46.5 cursor-pointer items-center justify-start gap-1.75 rounded-[7px] border-0 bg-transparent px-2 py-0 text-14 font-semibold tracking-[-0.01em] text-ink tabular-nums group-data-dlg/dlg:min-w-37.5 group-data-dlg/dlg:text-15 group-data-sm/mp:h-7 group-data-sm/mp:min-w-26 group-data-sm/mp:text-13 hover:bg-hover-2 aria-[expanded=true]:bg-hover-2 max-[760px]:group-data-phm/phm:min-w-0 max-[760px]:group-data-phm/phm:flex-1"
          type="button"
          :data-value="model ?? ''"
          aria-haspopup="dialog"
          :aria-expanded="open ? 'true' : 'false'"
          @click="toggle"
        >
          <Icon
            class="first:text-brand"
            name="calendar"
            :size="16"
          /><span
            class="flex-1 text-left max-[760px]:[[data-phm]_[data-mptrig]>&]:overflow-hidden max-[760px]:[[data-phm]_[data-mptrig]>&]:text-ellipsis max-[760px]:[[data-phm]_[data-mptrig]>&]:whitespace-nowrap"
            >{{ label }}</span
          ><Icon
            class="first:text-brand"
            name="chev-d"
            :size="14"
          />
        </button>
        <button
          data-testid="mpstep"
          class="inline-grid h-8.5 w-8.5 cursor-pointer place-items-center rounded-[7px] border-0 bg-transparent text-ink-2 group-data-sm/mp:h-7 group-data-sm/mp:w-7 hover:bg-hover-2 hover:text-ink"
          type="button"
          :aria-label="t('kit.nextMonth')"
          @click="go(addMonths(shown, 1))"
        >
          <Icon
            name="chev-r"
            :size="16"
          />
        </button>
        <button
          data-testid="mpstep"
          v-tip="t('kit.thisMonth')"
          class="inline-grid h-8.5 w-8.5 cursor-pointer place-items-center rounded-[7px] border-0 bg-transparent text-ink-2 group-data-sm/mp:h-7 group-data-sm/mp:w-7 hover:bg-hover-2 hover:text-ink aria-[disabled=true]:cursor-default aria-[disabled=true]:opacity-35 aria-[disabled=true]:hover:bg-transparent"
          type="button"
          :aria-label="t('kit.thisMonth')"
          :aria-disabled="atNow ? 'true' : 'false'"
          @click="go(now)"
        >
          <Icon
            name="undo"
            :size="16"
          />
        </button>
      </span>
      <template v-if="open">
        <span
          class="fixed inset-0 z-40"
          @click="open = false"
        />
        <MonthPopup
          :model="model"
          :shown="shown"
          :now="now"
          :field="field"
          :clearable="clearable"
          :band="band"
          :changed="changed"
          @go="go"
          ><template #legend><slot name="legend" /></template
        ></MonthPopup>
      </template> </span
  ></component>
</template>
