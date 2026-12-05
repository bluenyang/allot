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
  <span class="dd">
    <button
      ref="trig"
      class="ddtrig cptrig"
      type="button"
      aria-haspopup="dialog"
      :aria-expanded="open ? 'true' : 'false'"
      :aria-label="t('kit.pickColour', { v: model })"
      :style="{ '--ddw': width ?? '150px' }"
      @click="open ? shut(true) : show()"
      @keydown="key"
    >
      <i
        class="csw2"
        :style="{ background: model }"
      /><b>{{ model }}</b><Icon name="chev-d" />
    </button>
    <template v-if="open">
      <span
        class="ddbg"
        @click="shut(false)"
      />
      <span
        ref="pop"
        class="ddpop cppop"
        role="dialog"
        :aria-label="t('kit.pickColour', { v: model })"
        @keydown="pkey"
      >
        <span
          :id="`${id}-pl`"
          class="lbl"
          style="margin: 0"
          >{{ t('kit.presets') }}</span
        >
        <span
          class="cpgrid"
          role="radiogroup"
          :aria-labelledby="`${id}-pl`"
        >
          <button
            v-for="p in presets"
            :key="p[0]"
            v-tip="`${p[1]} ${p[0]}`"
            :class="['cps', { on: p[0] === model }]"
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
          class="lbl"
          :for="`${id}-in`"
          style="margin: 0"
          >HEX</label
        >
        <input
          :id="`${id}-in`"
          ref="qin"
          class="in mono"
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
          class="hint"
          role="alert"
          style="color: var(--warn-ink)"
          >{{ t('kit.hexBad') }}</span
        >
        <span
          :id="`${id}-h`"
          class="hint"
          >{{ t('kit.hexHint') }}</span
        >
      </span>
    </template>
  </span>
</template>
