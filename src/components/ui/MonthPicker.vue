<script setup lang="ts">
// 달 고르기 (board 고르기 칸 > 달 고르기 · 날짜 칸): ‹ the month › and 이번 달로 (always in the same place, faint when
// this month is shown). The month opens a year of 4×3 months: 지금 marks this month, a band under a month shows the
// phase it belongs to (`band`), 바뀜 a month that changes something (`changed`). Any month, no end.
// `sm`: the small one of a tool row ("2026. 11"); `field`: a month used as an input (may be empty: `placeholder`,
// `clearable`; no bands; in `.fmp`). In a dialog the year floats over the dialog (fixed, kit.css `.dlg .mppop`).
import { computed, nextTick, ref } from 'vue'

import { lang, t } from '../../i18n'
import { vTip } from '../../lib/tooltip'
import { addMonths, monthCell, monthFull, monthShortNum, parseYm } from './dates'
import Icon from './Icon.vue'

export interface MonthBand {
  color?: string
  note?: string
  noteColor?: string
  aria?: string
}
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
const year = ref(0)
const root = ref<HTMLElement | null>(null)
const trig = ref<HTMLButtonElement | null>(null)
const pop = ref<HTMLElement | null>(null)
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
const cells = computed(() =>
  Array.from({ length: 12 }, (_, i) => {
    const ym = `${String(year.value).padStart(4, '0')}-${String(i + 1).padStart(2, '0')}`
    const b = props.field ? undefined : props.band?.(ym)
    const ch = !props.field && !!props.changed?.(ym)
    const note = ym === props.now ? t('kit.now') : (b?.note ?? (ch ? t('kit.changed') : ''))
    return {
      ym,
      label: monthCell(i + 1, lang.value),
      note,
      nfg:
        ym === props.now
          ? 'var(--brand)'
          : b?.note
            ? (b.noteColor ?? 'var(--label)')
            : 'var(--label)',
      band: b?.color ?? 'transparent',
      on: ym === model.value,
      isNow: ym === props.now,
      aria:
        monthFull(ym, lang.value) +
        (b?.aria ? `, ${b.aria}` : '') +
        (note === t('kit.now') || note === t('kit.changed') ? `, ${note}` : ''),
    }
  }),
)

async function toggle() {
  if (open.value) {
    open.value = false
    return
  }
  year.value = Number(shown.value.slice(0, 4))
  open.value = true
  await nextTick()
  // in a dialog: fixed, under the field (above when there is more room there), inside the screen (board _mpk)
  const p = pop.value
  const box = root.value?.querySelector<HTMLElement>('[role="group"]')
  if (!p || !box || !root.value?.closest('[role="dialog"]')) return
  const b = box.getBoundingClientRect()
  const vh = window.innerHeight
  const vw = document.documentElement.clientWidth
  const below = vh - b.bottom - 12
  p.style.top = `${Math.round(p.offsetHeight > below && b.top - 12 > below ? Math.max(8, b.top - 6 - p.offsetHeight) : b.bottom + 6)}px`
  p.style.left = `${Math.round(Math.max(8, Math.min(b.left, vw - 8 - p.offsetWidth)))}px`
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
    class="max-[760px]:[&:is(span)]:[&:has(.mp)]:[.phm>&]:[flex:1_1_auto] max-[760px]:[&:is(span)]:[&:has(.mp)]:[.phm>&]:min-w-0 max-[760px]:[&:is(span)]:[&:has(.mp)]:[.phm>&]:flex"
    :is="field ? 'div' : 'span'"
    :class="{ 'flex flex-wrap items-center gap-1.5': field }"
    ><span
      class="relative inline-flex max-[760px]:[.phm_&]:flex max-[760px]:[.phm_&]:min-w-0 max-[760px]:[.phm_&]:[flex:1_1_auto]"
      ref="root"
      :class="['mp', { sm, r: right }]"
      @keydown="esc"
    >
      <span
        class="inline-flex items-center gap-0.5 rounded-[10px] border border-line bg-card p-0.75 [.dlg_&]:h-11 [.dlg_&]:p-1 max-[760px]:[.phm_&]:min-w-0 max-[760px]:[.phm_&]:flex-1"
        role="group"
        :aria-label="group ?? t('kit.month')"
      >
        <button
          data-testid="mpstep"
          class="inline-grid h-8.5 w-8.5 cursor-pointer place-items-center rounded-[7px] border-0 bg-transparent text-ink-2 hover:bg-hover-2 hover:text-ink [.mp.sm_&]:h-7 [.mp.sm_&]:w-7"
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
          class="mptrig inline-flex h-8.5 min-w-46.5 cursor-pointer items-center justify-start gap-1.75 rounded-[7px] border-0 bg-transparent px-2 py-0 text-14 font-semibold tracking-[-0.01em] text-ink tabular-nums hover:bg-hover-2 aria-[expanded=true]:bg-hover-2 [.dlg_&]:min-w-37.5 [.dlg_&]:text-15 [.mp.sm_&]:h-7 [.mp.sm_&]:min-w-26 [.mp.sm_&]:text-13 max-[760px]:[.phm_&]:min-w-0 max-[760px]:[.phm_&]:flex-1"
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
            class="flex-1 text-left max-[760px]:[.phm_.mptrig>&]:overflow-hidden max-[760px]:[.phm_.mptrig>&]:text-ellipsis max-[760px]:[.phm_.mptrig>&]:whitespace-nowrap"
            >{{ label }}</span
          ><Icon
            class="first:text-brand"
            name="chev-d"
            :size="14"
          />
        </button>
        <button
          data-testid="mpstep"
          class="inline-grid h-8.5 w-8.5 cursor-pointer place-items-center rounded-[7px] border-0 bg-transparent text-ink-2 hover:bg-hover-2 hover:text-ink [.mp.sm_&]:h-7 [.mp.sm_&]:w-7"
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
          class="inline-grid h-8.5 w-8.5 cursor-pointer place-items-center rounded-[7px] border-0 bg-transparent text-ink-2 hover:bg-hover-2 hover:text-ink aria-[disabled=true]:cursor-default aria-[disabled=true]:opacity-35 aria-[disabled=true]:hover:bg-transparent [.mp.sm_&]:h-7 [.mp.sm_&]:w-7"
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
        <span
          data-testid="mppop"
          ref="pop"
          class="absolute top-[calc(100%_+_6px)] left-0 z-41 flex w-78 flex-col gap-2 rounded-[12px] border border-line bg-card p-3 shadow-[0_12px_32px_var(--sh-16)] [.dlg_&]:fixed [.mp.r_&]:right-0 [.mp.r_&]:left-auto"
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
              class="inline-grid h-8.5 w-8.5 cursor-pointer place-items-center rounded-[7px] border-0 bg-transparent text-ink-2 hover:bg-hover-2 hover:text-ink [.mp.sm_&]:h-7 [.mp.sm_&]:w-7"
              type="button"
              :aria-label="t('kit.prevYear')"
              @click="year--"
            >
              <Icon
                name="chev-l"
                :size="16"
              />
            </button>
            <b class="text-16 font-extrabold tabular-nums">{{
              lang === 'en' ? year : `${year}년`
            }}</b>
            <button
              data-testid="mpstep"
              class="inline-grid h-8.5 w-8.5 cursor-pointer place-items-center rounded-[7px] border-0 bg-transparent text-ink-2 hover:bg-hover-2 hover:text-ink [.mp.sm_&]:h-7 [.mp.sm_&]:w-7"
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
                'mpc',
                {
                  'on bg-brand! font-bold! text-on-brand!': c.on,
                  'now border! border-brand!': c.isNow,
                },
              ]"
              type="button"
              :data-ym="c.ym"
              :aria-pressed="c.on ? 'true' : 'false'"
              :aria-label="c.aria"
              @click="go(c.ym)"
            >
              <span>{{ c.label }}</span
              ><small
                class="min-h-3.5 text-11 leading-3.5 font-bold [.mpc.on_&]:text-on-brand!"
                :style="{ color: c.nfg }"
                >{{ c.note }}</small
              ><i
                class="absolute right-2.5 bottom-1.25 left-2.5 h-0.75 rounded-[2px] [.mpc.on_&]:opacity-75"
                :style="{ background: c.band }"
              />
            </button>
          </span>
          <span
            data-testid="mpfoot"
            class="flex items-center justify-between gap-2 border-t border-t-pale pt-2 text-12 text-ink-3"
          >
            <button
              class="sm inline-flex h-8.5 items-center justify-center gap-1.5 rounded-[8px] border border-transparent bg-transparent px-1.5! px-3 py-0 py-0! text-13 font-bold! font-medium whitespace-nowrap text-brand! text-ink-2 no-underline hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50 [.dlg_&]:h-10 [.dlg_&]:px-4 [.dlg_&]:py-0 [.dlg_&]:text-14"
              type="button"
              @click="go(now)"
            >
              {{ t('kit.thisMonth') }}
            </button>
            <button
              v-if="clearable && model"
              class="sm inline-flex h-8.5 items-center justify-center gap-1.5 rounded-[8px] border border-transparent bg-transparent px-1.5! px-3 py-0 py-0! text-13 font-medium whitespace-nowrap text-ink-2 no-underline hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50 [.dlg_&]:h-10 [.dlg_&]:px-4 [.dlg_&]:py-0 [.dlg_&]:text-14"
              type="button"
              @click="go('')"
            >
              {{ t('kit.clear') }}
            </button>
            <slot name="legend" />
          </span>
        </span>
      </template> </span
  ></component>
</template>
