<script setup lang="ts">
// 색 고르기 (board 고르기 칸 > 색 고르기): the field shows the colour and its HEX; it opens presets (radio) and a HEX box.
// A valid #RRGGBB applies at once; anything else says how to write it. Esc closes back to the field.
import { computed, nextTick, ref } from 'vue'

import { t } from '../../i18n'
import { vTip } from '../../lib/tooltip'
import { place, uid } from './float'
import Icon from './Icon.vue'

defineProps<{ presets: readonly (readonly [string, string])[]; width?: string }>()
const model = defineModel<string>({ required: true })
const open = ref(false)
const raw = ref<string | null>(null)
const trig = ref<HTMLButtonElement | null>(null)
const pop = ref<HTMLElement | null>(null)
const qin = ref<HTMLInputElement | null>(null)
const id = uid('cp')
const isHex = (h: string) => /^#[0-9A-Fa-f]{6}$/.test(h)
const norm = (v: string) => (v.startsWith('#') ? v : `#${v}`)
const txt = computed(() => raw.value ?? model.value)
const bad = computed(() => !!txt.value && !isHex(norm(txt.value)))
async function show() {
  raw.value = null
  open.value = true
  await nextTick()
  if (pop.value && trig.value) place(pop.value, trig.value)
  qin.value?.focus({ preventScroll: true })
  qin.value?.select()
}
function shut(back: boolean) {
  open.value = false
  raw.value = null
  if (back) void nextTick(() => trig.value?.focus())
}
function hex(e: Event) {
  const v = (e.target as HTMLInputElement).value.trim()
  raw.value = v
  const h = norm(v).toUpperCase()
  if (isHex(h)) model.value = h
}
function key(e: KeyboardEvent) {
  if (!open.value && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    e.preventDefault()
    void show()
  }
}
function pkey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    shut(true)
  }
}
</script>

<template>
  <span
    data-dd
    class="group/dd relative inline-flex min-w-0"
  >
    <button
      data-testid="ddtrig"
      ref="trig"
      data-ddtrig
      class="group/ddtrig inline-flex h-8.5 min-w-[var(--ddw,_148px)] cursor-pointer items-center justify-between gap-1.5 rounded-[8px] border border-line-2 bg-card pt-0 pr-2 pb-0 pl-2.5 text-13 whitespace-nowrap text-ink hover:border-brand aria-[expanded=true]:border-brand"
      type="button"
      aria-haspopup="dialog"
      :aria-expanded="open ? 'true' : 'false'"
      :aria-label="t('kit.pickColour', { v: model })"
      :style="{ '--ddw': width ?? '150px' }"
      @click="open ? shut(true) : show()"
      @keydown="key"
    >
      <i
        class="inline-block h-4.5 w-4.5 flex-none rounded-[5px] shadow-[inset_0_0_0_1px_var(--sh-12)]"
        :style="{ background: model }"
      /><b
        class="min-w-0 flex-1 overflow-hidden text-left font-['IBM_Plex_Mono',_monospace] font-bold text-ellipsis"
        >{{ model }}</b
      ><Icon
        class="h-4 w-4 text-ink-3 [transition:transform_0.12s_ease] group-aria-expanded/ddtrig:[transform:rotate(180deg)]"
        name="chev-d"
      />
    </button>
    <template v-if="open">
      <span
        class="fixed inset-0 z-40"
        @click="shut(false)"
      />
      <span
        ref="pop"
        data-cppop
        class="group/cppop fixed z-41 flex max-h-80 w-66 min-w-45 flex-col gap-2 overflow-y-auto rounded-[10px] border border-line bg-card p-3 shadow-[0_12px_32px_var(--sh-16)]"
        role="dialog"
        :aria-label="t('kit.pickColour', { v: model })"
        @keydown="pkey"
      >
        <span
          data-testid="field-label"
          :id="`${id}-pl`"
          class="m-0! mb-1.5 block text-12 font-semibold text-label"
          >{{ t('kit.presets') }}</span
        >
        <span
          class="grid grid-cols-[repeat(5,_minmax(0,_1fr))] gap-1.5"
          role="radiogroup"
          :aria-labelledby="`${id}-pl`"
        >
          <button
            class="h-8 cursor-pointer rounded-[8px] border-2 border-transparent p-0 shadow-[inset_0_0_0_1px_var(--sh-12)] hover:[filter:brightness(1.08)]"
            v-for="p in presets"
            :key="p[0]"
            v-tip="`${p[1]} ${p[0]}`"
            :class="[{ 'on border-2! border-ink!': p[0] === model }]"
            type="button"
            role="radio"
            :aria-checked="p[0] === model ? 'true' : 'false'"
            :aria-label="`${p[1]} ${p[0]}`"
            :style="{ background: p[0] }"
            @click="
              model = p[0];
              raw = null
            "
          />
        </span>
        <label
          data-testid="field-label"
          class="m-0! mb-1.5 block text-12 font-semibold text-label"
          :for="`${id}-in`"
          >HEX</label
        >
        <input
          :id="`${id}-in`"
          ref="qin"
          class="block h-9.5 w-full rounded-[10px] border border-line bg-field px-3.5 py-0 font-['IBM_Plex_Mono',_monospace] text-14 text-ink aria-[invalid=true]:border-warn-ink"
          type="text"
          maxlength="7"
          placeholder="#RRGGBB"
          autocomplete="off"
          :value="txt"
          :aria-invalid="bad ? 'true' : 'false'"
          :aria-describedby="`${id}-h`"
          @input="hex"
        />
        <span
          v-if="bad"
          class="text-12 text-ink-3 text-warn-ink!"
          role="alert"
          >{{ t('kit.hexBad') }}</span
        >
        <span
          :id="`${id}-h`"
          class="text-12 text-ink-3"
          >{{ t('kit.hexHint') }}</span
        >
      </span>
    </template>
  </span>
</template>
