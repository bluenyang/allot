<script setup lang="ts">
// 큰 창 (board 창 · 표시 · 알림 > 큰 창, 아래 시트): forms open here, in the middle (600–720px; inputs 44px, text 15px);
// on a phone the same dialog is a sheet from the bottom (top corners 12px, up to 90vh). The head: the title, a line,
// the close button; `steps` puts the step line under it. The backdrop, the close button and Esc close it; focus goes
// into it and back to what opened it.
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'

import { t } from '../../i18n'
import IconButton from './IconButton.vue'

const props = defineProps<{
  title: string
  hint?: string
  width?: number
  steps?: readonly string[]
  step?: number
}>()
const emit = defineEmits<{ close: [] }>()
const box = ref<HTMLElement | null>(null)
let back: HTMLElement | null = null
const stepView = computed(() =>
  (props.steps ?? []).map((label, i) => {
    const k = i + 1
    const cur = props.step ?? 1
    return {
      label,
      cur: k === cur,
      fg: k <= cur ? (k === cur ? 'var(--ink)' : 'var(--brand)') : 'var(--ink-3)',
      bg: k < cur ? 'var(--brand-bg)' : k === cur ? 'var(--brand)' : 'var(--pale)',
      nfg: k < cur ? 'var(--brand)' : k === cur ? 'var(--on-brand)' : 'var(--ink-3)',
      mark: k < cur ? '✓' : String(k),
      bar: k <= cur ? 'var(--brand)' : 'var(--line)',
    }
  }),
)
// Esc closes the topmost dialog wherever the focus is (a field's own popover takes its Esc first: preventDefault)
const STACK: HTMLElement[] = ((globalThis as { __dlgStack?: HTMLElement[] }).__dlgStack ??= [])
function key(e: KeyboardEvent) {
  if (e.defaultPrevented || STACK[STACK.length - 1] !== box.value) return
  if (e.key === 'Enter') return enter(e)
  if (e.key !== 'Escape') return
  e.preventDefault()
  emit('close')
}
// Enter in a one-line field presses the foot's main button (다음 / 저장), as the form of the editors before did (spec 010
// A-9: Enter on step 1 goes on). Not while a Korean word is still being composed, not in a text area or on a button.
const NO_ENTER = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'file'])
function enter(e: KeyboardEvent) {
  const el = e.target
  if (
    e.isComposing ||
    !(el instanceof HTMLInputElement) ||
    NO_ENTER.has(el.type) ||
    !box.value?.contains(el)
  )
    return
  const pri = box.value.querySelector<HTMLButtonElement>('.foot .btn.pri')
  if (!pri || pri.disabled) return
  e.preventDefault()
  pri.click()
}
onMounted(async () => {
  back = document.activeElement as HTMLElement | null
  if (box.value) STACK.push(box.value)
  document.addEventListener('keydown', key)
  await nextTick()
  box.value
    ?.querySelector<HTMLElement>('input, textarea, button.ddtrig, button.dptrig, .foot .btn.pri')
    ?.focus()
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', key)
  const i = box.value ? STACK.indexOf(box.value) : -1
  if (i >= 0) STACK.splice(i, 1)
  back?.focus?.()
})
</script>

<template>
  <div
    class="dlgbg"
    @click.self="emit('close')"
  >
    <section
      ref="box"
      class="dlg"
      role="dialog"
      aria-modal="true"
      :aria-label="title"
      :style="{ width: `${width ?? 600}px` }"
    >
      <div :class="['ph', { top: steps }]">
        <div style="flex: 1; min-width: 0">
          <b style="display: block; font-size: 16px; padding: 2px 0 0">{{ title }}</b
          ><span
            v-if="hint"
            class="hint"
            style="display: block; margin-top: 4px"
            >{{ hint }}</span
          >
        </div>
        <IconButton
          icon="x"
          :label="t('kit.close')"
          @click="emit('close')"
        />
      </div>
      <ol
        v-if="steps"
        class="steps"
        :aria-label="t('kit.steps')"
      >
        <template
          v-for="(s, i) in stepView"
          :key="s.label"
        >
          <li
            v-if="i"
            class="bar"
            aria-hidden="true"
            :style="{ background: s.bar }"
          />
          <li
            :aria-current="s.cur ? 'step' : undefined"
            :style="{ color: s.fg }"
          >
            <span
              class="sn"
              :style="{ background: s.bg, color: s.nfg }"
              >{{ s.mark }}</span
            >{{ s.label }}
          </li>
        </template>
      </ol>
      <div
        class="sec dbody"
        style="gap: 14px; border-bottom: 0"
      >
        <slot />
      </div>
      <div
        v-if="$slots.foot"
        class="foot"
      >
        <slot name="foot" />
      </div>
    </section>
  </div>
</template>
