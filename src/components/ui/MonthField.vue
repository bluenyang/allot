<script setup lang="ts">
// MonthField (spec 019 S-4, kit `.mp.fix`): the month field of the app, in place of MonthInput. A box of
// ‹ [calendar · month ˅] › ↺ with a floating card: a year head (‹ year ›, no end either way), 4×3 months and
// '이번 달로'. The model is the string the app stores, `YYYY-MM`, and '' for none (a `clearable` field has a
// clear button). Every month of every year can be picked; `min` / `max` only mark months outside them in
// the card (MonthInput took a month outside them too). The card floats on Reka's Popover (it never pushes
// the page; it opens inside the dialog that holds the field); Escape closes the card only and the focus
// goes back to the trigger. Keys in the card: arrows move by a month (↑↓ by four), PageUp/PageDown by a
// year, Home/End to the year's first or last month, Enter/Space pick.
// The clear button keeps its place when there is nothing to clear (hidden, not removed: nothing moves).
// Names: a <label for="id"> (or, without one, `aria-label`) names the box (role group) and, with the month shown,
// the trigger. This month (the app's month under the month basis, `thisYm`) reads '{month} · 지금' on the trigger and '지금' under it in the card (kit `_mpick`), the
// card's word for this month taking the place of a `marks` word (that one stays in the month's name).
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger, PopoverAnchor } from 'reka-ui'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { lang, t } from '../../i18n'
import { thisYm } from '../../lib/month'
import Icon from '../Icon.vue'
import IconButton from './IconButton.vue'
import { vTip } from '../../lib/tooltip'
import { addMonths, monthName, monthText, parseYm, yearText, ymFrom } from './picker-text'

defineOptions({ inheritAttrs: false })
const props = defineProps<{ modelValue?: string | null; id?: string; min?: string; max?: string; clearable?: boolean; disabled?: boolean; placeholder?: string; ariaLabel?: string; size?: 'md' | 'sm'
  /** months to mark in the card with a short word under the month (돈의 흐름: where a phase starts, spec 019 S-11) */
  marks?: Record<string, string>
  /** the month '지금' marks and '이번 달로' goes to, when it is not this month of the basis (일정's events: the calendar month, spec 018 S-3) */
  now?: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const model = computed(() => (parseYm(props.modelValue) ? props.modelValue! : ''))
/** This month as the app names it (the month basis of the settings, `thisYm`): the month '지금' marks and '이번 달로' goes to,
 * the same month the pages open on — with a card or pay basis it can be the calendar month's neighbour. */
const now = computed(() => (parseYm(props.now) ? props.now! : thisYm()))
/** The month the steps and the card start from when the field is empty. */
const base = computed(() => model.value || (parseYm(props.placeholder) ? props.placeholder! : now.value))
const shown = computed(() => (model.value
  ? (model.value === now.value ? t('common.nowMonth', { month: monthText(model.value, lang.value) }) : monthText(model.value, lang.value))
  : parseYm(props.placeholder) ? monthText(props.placeholder!, lang.value) : t('common.noMonth')))

function commit(next: string) {
  if (next !== (props.modelValue ?? '')) emit('update:modelValue', next)
}
const step = (n: number) => commit(addMonths(base.value, n))
const atNow = computed(() => model.value === now.value)
/** '이번 달로' does nothing on this month, nor on an empty field (it would fill one the user left empty; the card has it) */
const homeOff = computed(() => atNow.value || !model.value)
function home() { if (!homeOff.value) commit(now.value) }
function clear() {
  commit('')
  trig.value?.$el?.focus?.()
}

const open = ref(false)
const year = ref(parseYm(base.value)!.y)
const focusYm = ref(base.value)
watch(open, async (o) => {
  if (!o) return
  focusYm.value = base.value
  year.value = parseYm(base.value)!.y
  await nextTick()
  focusCell()
})
const cells = computed(() => Array.from({ length: 12 }, (_, i) => {
  const ym = ymFrom(year.value, i + 1)
  const outside = (!!props.min && ym < props.min) || (!!props.max && ym > props.max)
  const mark = props.marks?.[ym]
  const isNow = ym === now.value
  const aria = [monthText(ym, lang.value), mark, isNow ? t('common.nowMark') : ''].filter(Boolean).join(', ')
  return { ym, label: monthName(i + 1, lang.value), on: ym === model.value, now: isNow, outside, mark: isNow ? t('common.nowMark') : mark, aria }
}))
function pick(ym: string) {
  commit(ym)
  open.value = false
}
const grid = ref<HTMLElement | null>(null)
function focusCell() {
  grid.value?.querySelector<HTMLElement>(`[data-ym="${focusYm.value}"]`)?.focus()
}
async function moveTo(ym: string) {
  focusYm.value = ym
  year.value = parseYm(ym)!.y
  await nextTick()
  focusCell()
}
function onKey(e: KeyboardEvent) {
  const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -4, ArrowDown: 4, PageUp: -12, PageDown: 12 }[e.key]
  if (d !== undefined) {
    e.preventDefault()
    void moveTo(addMonths(focusYm.value, d))
  } else if (e.key === 'Home' || e.key === 'End') {
    e.preventDefault()
    void moveTo(ymFrom(year.value, e.key === 'Home' ? 1 : 12))
  }
}
const yearLabel = computed(() => yearText(year.value, lang.value))
function stepYear(n: number) {
  year.value += n
  focusYm.value = ymFrom(year.value, parseYm(focusYm.value)!.m)
}
function cardHome() {
  open.value = false
  if (!atNow.value) commit(now.value) // the card's '이번 달로' fills an empty field too
}

const root = ref<HTMLElement | null>(null)
const trig = ref<{ $el: HTMLElement } | null>(null)
const host = ref<HTMLElement | 'body'>('body')
const labelId = ref('')
const uid = `mf-${Math.random().toString(36).slice(2, 9)}`
const valueId = `${uid}-v`
const nameId = `${uid}-n`
/** The field's name: its <label for="id">, else a hidden text of `aria-label`. */
const nameRef = computed(() => labelId.value || nameId)
onMounted(() => {
  host.value = (root.value?.closest('[role="dialog"],[role="alertdialog"]') as HTMLElement | null) ?? 'body'
  if (props.id) {
    const l = document.querySelector<HTMLLabelElement>(`label[for="${CSS.escape(props.id)}"]`)
    if (l) {
      if (!l.id) l.id = `${props.id}-l`
      labelId.value = l.id
    }
  }
})
function onEscape(e: KeyboardEvent) {
  e.preventDefault()
  open.value = false
}
</script>

<template>
  <span ref="root" class="mp fix" :class="[$attrs.class, size === 'sm' && 'sm', { off: disabled }]" :style="$attrs.style as any">
    <span v-if="!labelId" :id="nameId" class="vh">{{ ariaLabel ?? t('common.pickMonth') }}</span>
    <PopoverRoot v-model:open="open">
      <PopoverAnchor as-child>
        <span class="mpbox" role="group" :aria-labelledby="nameRef">
          <button v-tip="t('shell.prevMonth')" class="mpstep" type="button" :aria-label="t('shell.prevMonth')" :disabled="disabled" @click="step(-1)"><Icon name="chev-l" :size="16" /></button>
          <PopoverTrigger :id="id" ref="trig" class="mptrig" type="button" :disabled="disabled" :aria-labelledby="`${nameRef} ${valueId}`" :data-value="model">
            <Icon name="calendar" :size="16" /><span class="mpval"><span :id="valueId" class="num" :class="{ mpph: !model }">{{ shown }}</span></span><Icon name="chev-d" :size="14" />
          </PopoverTrigger>
          <button v-tip="t('shell.nextMonth')" class="mpstep" type="button" :aria-label="t('shell.nextMonth')" :disabled="disabled" @click="step(1)"><Icon name="chev-r" :size="16" /></button>
          <button v-tip="t('common.toThisMonth')" class="mpstep mphome" type="button" :aria-label="t('common.toThisMonth')" :aria-disabled="homeOff ? 'true' : 'false'" :disabled="disabled" @click="home"><Icon name="k-undo" :size="16" /></button>
        </span>
      </PopoverAnchor>
      <IconButton v-if="clearable" icon="k-x" size="sm" class="mpclr" :class="{ gone: !model || disabled }" :label="t('common.clearMonth')" @click="clear" />
      <PopoverPortal :to="host">
        <PopoverContent class="mppop" role="dialog" :aria-label="t('common.pickMonth')" side="bottom" align="start" :side-offset="6" :collision-padding="8" @escape-key-down="onEscape" @open-auto-focus.prevent>
          <div class="mphead">
            <button v-tip="t('common.prevYear')" class="mpstep" type="button" :aria-label="t('common.prevYear')" @click="stepYear(-1)"><Icon name="chev-l" :size="16" /></button>
            <b class="num">{{ yearLabel }}</b>
            <button v-tip="t('common.nextYear')" class="mpstep" type="button" :aria-label="t('common.nextYear')" @click="stepYear(1)"><Icon name="chev-r" :size="16" /></button>
          </div>
          <div ref="grid" class="mpgrid" @keydown="onKey">
            <button v-for="c in cells" :key="c.ym" class="mpc" :class="{ on: c.on, now: c.now, out: c.outside }" type="button" :data-ym="c.ym" :tabindex="c.ym === focusYm ? 0 : -1" :aria-pressed="c.on ? 'true' : 'false'" :aria-label="c.aria" @click="pick(c.ym)"><span>{{ c.label }}</span><small v-if="c.mark" class="mpm" aria-hidden="true">{{ c.mark }}</small></button>
          </div>
          <div class="mpfoot"><button class="btn sm ghost mpnow" type="button" @click="cardHome">{{ t('common.toThisMonth') }}</button></div>
        </PopoverContent>
      </PopoverPortal>
    </PopoverRoot>
  </span>
</template>

<style>
/* kit `.mp` / `.mp.fix` (spec 019 S-4) */
.mp{position:relative;display:inline-flex;align-items:center;gap:4px;min-width:0;max-width:100%}
.mpbox{display:inline-flex;align-items:center;gap:2px;padding:2px;border:1px solid var(--border-strong);border-radius:9px;background:var(--input);min-width:0}
.mp.fix{display:flex;width:100%}
.mp.fix .mpbox{flex:1;height:40px;padding:4px}
.mp.fix:not(.sm) .mpbox{container-type:inline-size}
/* a narrow field keeps the month whole: first the 이번 달로 step goes (the card has its own), then the ‹ › steps (the card has every month) */
@container (max-width:240px){.mpbox .mphome{display:none}}
@container (max-width:180px){.mpbox .mpstep{display:none}}
/* in a dialog (two to a row, spec 019 S-20) the month and its '· 지금' stay whole: the steps give way first (the card has
   every month and '이번 달로') */
@container (max-width:330px){.dlg .mpbox .mphome{display:none}}
@container (max-width:300px){.dlg .mpbox .mpstep{display:none}}
.mp.fix.sm{display:inline-flex;width:auto}
.mp.fix.sm .mpbox{flex:none;height:34px;padding:2px}
.dlg .mp.fix .mpbox{height:44px}
.mpstep{width:30px;height:30px;display:inline-grid;place-items:center;flex:none;border:0;border-radius:6px;background:transparent;color:var(--muted);cursor:pointer}
.mpstep:hover:not(:disabled){background:var(--fill);color:var(--text)}
.mpstep svg{width:16px;height:16px}
.mpstep:disabled{cursor:not-allowed;opacity:.45}
.mphome[aria-disabled="true"]{opacity:.35;cursor:default}
.mphome[aria-disabled="true"]:hover{background:transparent}
.mptrig{display:inline-flex;align-items:center;gap:7px;height:30px;min-width:150px;padding:0 8px;border:0;border-radius:6px;background:transparent;font:inherit;font-size:15px;font-weight:700;color:var(--text);cursor:pointer;font-variant-numeric:tabular-nums;letter-spacing:-.01em;min-width:0}
.mp.fix .mptrig{flex:1;min-width:0}
/* the small field's trigger has one width for every month (kit `.mptrig` min-width 186px fits '2026년 12월 · 지금'): a step
   from 9월 to 10월, 12월 to 1월 or off '· 지금' moves none of its buttons */
.mp.fix.sm .mptrig{flex:none;width:186px}
/* rc2-10 item 8: a phone of 380px or less — the small field's trigger drops its calendar icon (the field says what it is)
   and keeps one narrower width, so the field fits the head and still never changes width */
@media (max-width:380px){.mp.fix.sm .mptrig{width:160px}.mp.fix.sm .mptrig > svg:first-child{display:none}}
.mptrig > .mpval{flex:1;min-width:0;display:grid;text-align:left}
.mpval > span{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mptrig .mpph{color:var(--subtle);font-weight:500}
.mptrig:hover:not(:disabled),.mptrig[aria-expanded="true"]{background:var(--fill)}
.mptrig svg{width:16px;height:16px;flex:none}
.mptrig svg:first-child{color:var(--primary-text)}
.mptrig svg:last-child{width:14px;height:14px;color:var(--subtle)}
.mptrig:disabled{cursor:not-allowed}
.mp.off .mpbox{background:var(--surface-2);color:var(--subtle)}
.mp.sm .mptrig{font-size:13px}
.dlg .mp.fix .mptrig{height:34px}
.dlg .mp.fix .mpstep{width:34px;height:34px}
.mpclr.gone{visibility:hidden}
.mppop{z-index:60;width:312px;max-width:calc(100vw - 16px);padding:12px;display:flex;flex-direction:column;gap:8px;background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:12px;box-shadow:var(--shadow-menu);outline:none}
.mphead{display:flex;align-items:center;justify-content:space-between}
.mphead b{font-size:16px;font-weight:800}
.mpgrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
.mpc{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;height:56px;border:1px solid transparent;border-radius:9px;background:transparent;font:inherit;font-size:15px;font-weight:600;color:var(--text);cursor:pointer;overflow:hidden}
.mpc:hover{background:var(--fill)}
.mpc:focus-visible{outline:2px solid var(--primary-text);outline-offset:1px}
.mpc.now{border-color:var(--primary-text)}
.mpc.out{color:var(--subtle)}
.mpc.on{background:var(--primary);color:var(--primary-ink);font-weight:700}
.mpc .mpm{font-size:11px;font-weight:700;line-height:14px;color:var(--primary-text);white-space:nowrap}
.mpc.on .mpm{color:inherit}
.mpfoot{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:8px;border-top:1px solid var(--divider);font-size:12px;color:var(--subtle)}
.mpfoot .mpnow{padding:0 6px;color:var(--primary-text);font-weight:700}
@media (max-width:760px){.mpc{height:52px}.mpstep{width:36px;height:36px}}
</style>
