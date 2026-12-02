<script setup lang="ts">
// DateField (spec 019 S-4, kit `.dpf`): the date field of the app, in place of DateInput. A trigger that
// looks like an input ([calendar  2026. 11. 18. (수)  ˅]) and a floating day card: ‹‹ ‹ month › ›› (no end),
// a 6×7 day grid from Sunday and '오늘'. The model is the string the app stores, `YYYY-MM-DD`, and '' for none
// (a `clearable` field has a clear button that keeps its place). Any day can be picked; `min` / `max` only
// mark the days outside them (DateInput took them too). The card floats on Reka's Popover (it opens inside
// the dialog that holds the field); it opens with the focus on the chosen day (today when empty). Keys in
// the card: arrows move by a day (↑↓ by a week), PageUp/PageDown by a month (with Shift by a year),
// Home/End to the week's ends, Enter/Space pick, Escape closes the card only and the focus goes back.
// Names: a <label for="id"> (or, without one, `aria-label`) names the field (role group) and, with the date shown,
// the trigger.
import { PopoverAnchor, PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { lang, t } from '../../i18n'
import { ymd } from '../../lib/calc'
import { localToday } from '../../lib/now'
import Icon from '../Icon.vue'
import IconButton from './IconButton.vue'
import { addDays, addMonths, dateLong, dateText, monthGrid, monthText, parseYmd, weekday, weekdayNames } from './picker-text'

defineOptions({ inheritAttrs: false })
const props = defineProps<{ modelValue?: string | null; id?: string; min?: string; max?: string; clearable?: boolean; disabled?: boolean; ariaLabel?: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const model = computed(() => (parseYmd(props.modelValue) ? props.modelValue! : ''))
const today = computed(() => ymd(localToday()))
const shown = computed(() => (model.value ? dateText(model.value, lang.value) : t('common.noDate')))

function commit(next: string) {
  if (next !== (props.modelValue ?? '')) emit('update:modelValue', next)
}
function clear() {
  commit('')
  trig.value?.$el?.focus?.()
}

const open = ref(false)
const focusDay = ref(model.value || today.value)
const view = ref(focusDay.value.slice(0, 7))
watch(open, async (o) => {
  if (!o) return
  focusDay.value = model.value || today.value
  view.value = focusDay.value.slice(0, 7)
  await nextTick()
  focusCell()
})
const head = computed(() => monthText(view.value, lang.value))
const wds = computed(() => weekdayNames(lang.value).map((label, i) => ({ label, cls: i === 0 ? 'sun' : i === 6 ? 'sat' : '' })))
const cells = computed(() => {
  const [y, m] = view.value.split('-').map(Number) as [number, number]
  return monthGrid(y, m).map(({ ymd: d, out }) => {
    const wd = weekday(Number(d.slice(0, 4)), Number(d.slice(5, 7)), Number(d.slice(8)))
    return {
      ymd: d, n: Number(d.slice(8)), out, on: d === model.value, now: d === today.value,
      outside: (!!props.min && d < props.min) || (!!props.max && d > props.max),
      cls: wd === 0 ? 'sun' : wd === 6 ? 'sat' : '', aria: dateLong(d, lang.value),
    }
  })
})
function pick(d: string) {
  commit(d)
  open.value = false
}
const grid = ref<HTMLElement | null>(null)
function focusCell() {
  grid.value?.querySelector<HTMLElement>(`[data-ymd="${focusDay.value}"]`)?.focus()
}
async function moveTo(d: string) {
  focusDay.value = d
  view.value = d.slice(0, 7)
  await nextTick()
  focusCell()
}
function shiftMonth(d: string, n: number) {
  const v = parseYmd(d)!
  const ym = addMonths(d.slice(0, 7), n)
  const last = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5)), 0)).getUTCDate()
  return `${ym}-${String(Math.min(v.d, last)).padStart(2, '0')}`
}
function onKey(e: KeyboardEvent) {
  const f = focusDay.value
  const wd = weekday(Number(f.slice(0, 4)), Number(f.slice(5, 7)), Number(f.slice(8)))
  const next = ({
    ArrowLeft: () => addDays(f, -1), ArrowRight: () => addDays(f, 1), ArrowUp: () => addDays(f, -7), ArrowDown: () => addDays(f, 7),
    PageUp: () => shiftMonth(f, e.shiftKey ? -12 : -1), PageDown: () => shiftMonth(f, e.shiftKey ? 12 : 1),
    Home: () => addDays(f, -wd), End: () => addDays(f, 6 - wd),
  } as Record<string, () => string>)[e.key]
  if (!next) return
  e.preventDefault()
  void moveTo(next())
}
function stepView(n: number) {
  view.value = addMonths(view.value, n)
  focusDay.value = shiftMonth(focusDay.value, n)
}
function toToday() {
  pick(today.value)
}

const root = ref<HTMLElement | null>(null)
const trig = ref<{ $el: HTMLElement } | null>(null)
const host = ref<HTMLElement | 'body'>('body')
const labelId = ref('')
const uid = `df-${Math.random().toString(36).slice(2, 9)}`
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
  <span ref="root" class="dpf" role="group" :aria-labelledby="nameRef" :class="$attrs.class" :style="$attrs.style as any">
    <span v-if="!labelId" :id="nameId" class="vh">{{ ariaLabel ?? t('common.pickDate') }}</span>
    <PopoverRoot v-model:open="open">
      <PopoverAnchor as-child>
        <PopoverTrigger :id="id" ref="trig" class="dptrig" type="button" :disabled="disabled" :aria-labelledby="`${nameRef} ${valueId}`" :data-value="model">
          <Icon name="calendar" :size="16" /><b :id="valueId" class="num" :class="{ ph: !model }">{{ shown }}</b><Icon name="chev-d" :size="16" />
        </PopoverTrigger>
      </PopoverAnchor>
      <IconButton v-if="clearable" icon="k-x" size="sm" class="dpclr" :class="{ gone: !model || disabled }" :label="t('common.clearDate')" @click="clear" />
      <PopoverPortal :to="host">
        <PopoverContent class="dppop" role="dialog" :aria-label="t('common.pickDate')" side="bottom" align="start" :side-offset="6" :collision-padding="8" @escape-key-down="onEscape" @open-auto-focus.prevent>
          <div class="mphead">
            <span class="dpsteps">
              <button class="mpstep" type="button" :aria-label="t('common.prevYear')" @click="stepView(-12)"><Icon name="chev-l" :size="14" /><Icon name="chev-l" :size="14" class="dbl" /></button>
              <button class="mpstep" type="button" :aria-label="t('shell.prevMonth')" @click="stepView(-1)"><Icon name="chev-l" :size="16" /></button>
            </span>
            <b class="num" :data-ym="view">{{ head }}</b>
            <span class="dpsteps">
              <button class="mpstep" type="button" :aria-label="t('shell.nextMonth')" @click="stepView(1)"><Icon name="chev-r" :size="16" /></button>
              <button class="mpstep" type="button" :aria-label="t('common.nextYear')" @click="stepView(12)"><Icon name="chev-r" :size="14" /><Icon name="chev-r" :size="14" class="dbl" /></button>
            </span>
          </div>
          <div class="dpgrid" aria-hidden="true"><small v-for="(w, i) in wds" :key="i" :class="w.cls">{{ w.label }}</small></div>
          <div ref="grid" class="dpgrid" @keydown="onKey">
            <button v-for="c in cells" :key="c.ymd" class="dpc" :class="[c.cls, { on: c.on, now: c.now, out: c.out, outside: c.outside }]" type="button" :data-ymd="c.ymd" :tabindex="c.ymd === focusDay ? 0 : -1" :aria-pressed="c.on ? 'true' : 'false'" :aria-label="c.aria" @click="pick(c.ymd)">{{ c.n }}</button>
          </div>
          <div class="mpfoot"><button class="btn sm ghost mpnow" type="button" @click="toToday">{{ t('common.today') }}</button><span class="hint">{{ t('common.anyDate') }}</span></div>
        </PopoverContent>
      </PopoverPortal>
    </PopoverRoot>
  </span>
</template>

<style>
/* kit `.dpf` (spec 019 S-4) */
.dpf{position:relative;display:flex;align-items:center;gap:6px;width:100%;min-width:0}
.dptrig{flex:1;min-width:0;display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 10px;border:1px solid var(--border-strong);border-radius:var(--r-ctl);background:var(--input);color:var(--text);font:inherit;text-align:left;cursor:pointer}
.dptrig b{flex:1;min-width:0;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dptrig b.ph{color:var(--subtle)}
.dptrig > svg{flex:none}
.dptrig > svg:first-child{color:var(--primary-text)}
.dptrig > svg:last-child{color:var(--subtle)}
.dptrig:hover:not(:disabled),.dptrig[aria-expanded="true"]{border-color:var(--primary-text)}
.dptrig:disabled{background:var(--surface-2);color:var(--subtle);cursor:not-allowed}
.dlg .dptrig{height:44px;padding:0 12px;font-size:15px}
.dpclr.gone{visibility:hidden}
.dppop{z-index:60;width:300px;max-width:calc(100vw - 16px);padding:12px;display:flex;flex-direction:column;gap:6px;background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:12px;box-shadow:var(--shadow-menu);outline:none}
.dppop .mphead b{font-size:15px}
.dpsteps{display:inline-flex;gap:2px}
.dpsteps .dbl{margin-left:-9px}
.dpgrid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:2px;text-align:center}
.dpgrid small{font-size:11px;font-weight:700;line-height:20px;color:var(--subtle)}
.dpgrid small.sun,.dpc.sun{color:var(--sun)}
.dpgrid small.sat,.dpc.sat{color:var(--sat)}
.dpc{height:36px;border:1px solid transparent;border-radius:8px;background:transparent;color:var(--text);font:inherit;font-size:14px;font-weight:600;cursor:pointer;font-variant-numeric:tabular-nums}
.dpc:hover,.dpc:focus{background:var(--fill);outline:none}
.dpc:focus-visible{box-shadow:inset 0 0 0 2px var(--primary-text)}
.dpc.out{opacity:.45}
.dpc.outside{text-decoration:line-through}
.dpc.now{border-color:var(--primary-text)}
.dpc.on{background:var(--primary);color:var(--primary-ink)!important}
@media (max-width:760px){.dpc{height:40px}}
</style>
