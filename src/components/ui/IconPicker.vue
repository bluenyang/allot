<script setup lang="ts">
// 아이콘 고르기 (spec 019 S-19; kit `picker()` / `_ipick`, `.ipf .ipgrid .ipc`): the icon now in a tile with its name and
// '바꾸기' (aria-expanded). '바꾸기' opens the kit's 39 icons as a radio group (10 a row, 6 on a phone) in a card that
// floats under the button (above it when there is no room), so the dialog neither grows nor scrolls and no other control
// moves (the user's rule; A-? W-13); a pick, Esc or a click outside closes it and the focus goes back to the button.
// The value is the kit's name or null (= the default of its kind, `fallback`); '기본 아이콘으로' sets null. A stored name
// the list does not know is shown as the default and kept until the user picks another (S-22).
import { computed, nextTick, ref } from 'vue'
import { t } from '../../i18n'
import Icon from '../Icon.vue'
import { vTip } from '../../lib/tooltip'
import { drawName, knownIcon, PICK_ICONS, type PickIcon } from '../../lib/icon-pick'

const props = defineProps<{ modelValue: string | null | undefined; fallback: PickIcon; id?: string }>()
const emit = defineEmits<{ 'update:modelValue': [v: string | null] }>()
const open = ref(false)
const btn = ref<HTMLButtonElement | null>(null)
const grid = ref<HTMLElement | null>(null)
const pos = ref<Record<string, string>>({})
const cur = computed(() => knownIcon(props.modelValue))
const shown = computed(() => cur.value ?? props.fallback)
const nameOf = (n: PickIcon) => t(`iconPick.names.${n}`)
const curLabel = computed(() => (cur.value ? nameOf(cur.value) : t('iconPick.defName', { name: nameOf(props.fallback) })))
const lid = computed(() => `${props.id ?? 'ip'}-l`)

async function toggle() {
  if (open.value) return close()
  const r = btn.value!.getBoundingClientRect()
  const w = Math.min(440, window.innerWidth - 32)
  const h = window.innerWidth <= 760 ? 7 * 44 + 56 : 4 * 44 + 56
  const below = r.bottom + 6 + h <= window.innerHeight - 8
  const left = Math.max(16, Math.min(r.right - w, window.innerWidth - w - 16))
  pos.value = { left: `${left}px`, width: `${w}px`, ...(below ? { top: `${r.bottom + 6}px` } : { bottom: `${window.innerHeight - r.top + 6}px` }) }
  open.value = true
  await nextTick()
  ;(grid.value?.querySelector<HTMLElement>('.ipc.on') ?? grid.value?.querySelector<HTMLElement>('.ipc'))?.focus()
}
function close() {
  open.value = false
  btn.value?.focus()
}
function pick(n: PickIcon) {
  emit('update:modelValue', n)
  close()
}
function toDefault() {
  emit('update:modelValue', null)
  close()
}
/** ←→↑↓ move between the icons; Esc closes the card only (not the dialog under it). */
function key(e: KeyboardEvent, i: number) {
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return }
  const g = grid.value?.querySelector('.ipg')
  const cols = g ? getComputedStyle(g).gridTemplateColumns.split(' ').length || 10 : 10
  const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' ? cols : e.key === 'ArrowUp' ? -cols : 0
  if (!step) return
  e.preventDefault()
  const next = Math.min(PICK_ICONS.length - 1, Math.max(0, i + step))
  ;(g?.children[next] as HTMLElement | undefined)?.focus()
}
</script>

<template>
  <div class="field ipwrap" :data-testid="id ? `${id}-picker` : 'icon-picker'">
    <span :id="lid" class="lbl">{{ t('iconPick.label') }}</span>
    <div class="ipf">
      <span class="tile" aria-hidden="true"><Icon :name="drawName(shown)" :size="22" /></span>
      <b class="ipt" data-testid="icon-current">{{ curLabel }}</b>
      <button ref="btn" class="btn sm" type="button" :aria-expanded="open ? 'true' : 'false'" :aria-label="t('iconPick.changeOf', { name: curLabel })" data-testid="icon-change" @click="toggle">
        <Icon name="pencil" :size="16" />{{ t('iconPick.change') }}
      </button>
    </div>
    <template v-if="open">
      <span class="ipbg" aria-hidden="true" @click="close" @wheel="close"></span>
      <div ref="grid" class="ippop" :style="pos" @keydown.esc.stop.prevent="close">
        <div class="ipg" role="radiogroup" :aria-label="t('iconPick.grid')">
          <button v-for="(n, i) in PICK_ICONS" :key="n" v-tip="nameOf(n)" class="ipc" :class="{ on: cur === n }" type="button" role="radio" :aria-checked="cur === n ? 'true' : 'false'" :aria-label="nameOf(n)" :data-icon="n" @click="pick(n)" @keydown="key($event, i)">
            <Icon :name="drawName(n)" :size="20" />
          </button>
        </div>
        <button class="lnk" type="button" :disabled="!modelValue" data-testid="icon-default" @click="toDefault">{{ t('iconPick.def') }} · {{ nameOf(fallback) }}</button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.lbl{font-size:13px;font-weight:600;color:var(--label,var(--text-2))}
.ipf{display:flex;align-items:center;gap:10px;min-height:44px}
.tile{flex:none;width:44px;height:44px;border-radius:12px;display:grid;place-items:center;background:var(--fill);color:var(--text-2)}
.ipt{flex:1;min-width:0;font-size:15px;font-weight:600;overflow-wrap:anywhere}
.ipf .btn{flex:none;gap:6px}
.ipbg{position:fixed;inset:0;z-index:60}
.ippop{position:fixed;z-index:61;display:flex;flex-direction:column;gap:8px;padding:8px;border:1px solid var(--border);border-radius:10px;background:var(--surface);box-shadow:var(--shadow-pop)}
.ipg{display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:4px}
.ipc{display:grid;place-items:center;height:40px;padding:0;border:1px solid transparent;border-radius:8px;background:transparent;color:var(--text-2);cursor:pointer}
.ipc:hover{background:var(--ib-hover);color:var(--text)}
.ipc.on{background:var(--primary-soft);border-color:var(--primary-text);color:var(--primary-text)}
.ipc:focus-visible{outline:2px solid var(--primary-text);outline-offset:1px}
.lnk{align-self:flex-start;height:28px;padding:0 4px;border:0;background:none;color:var(--primary-text);font:inherit;font-size:13px;font-weight:600;cursor:pointer}
.lnk:disabled{color:var(--subtle);cursor:default}
@media (max-width:760px){.ipg{grid-template-columns:repeat(6,minmax(0,1fr))}}
</style>
