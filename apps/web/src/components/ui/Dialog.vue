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
      fg: k <= cur ? (k === cur ? 'text-ink' : 'text-brand') : 'text-ink-3',
      num:
        k < cur
          ? 'bg-brand-soft text-brand'
          : k === cur
            ? 'bg-brand text-on-brand'
            : 'bg-pale text-ink-3',
      mark: k < cur ? '✓' : String(k),
      bar: k <= cur ? 'bg-brand' : 'bg-line',
    }
  }),
)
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
  const pri = box.value.querySelector<HTMLButtonElement>('[data-slot="foot"] [data-kind="pri"]')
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
    ?.querySelector<HTMLElement>(
      'input, textarea, button[data-testid="ddtrig"], button[data-testid="dptrig"], [data-slot="foot"] [data-kind="pri"]',
    )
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
    class="fixed inset-0 z-60 flex items-start justify-center bg-scrim px-4 py-6 max-[760px]:z-80 max-[760px]:items-end max-[760px]:p-0"
    @click.self="emit('close')"
  >
    <!-- `data-dlg` with the `group/dlg` group: the kit rules of the page content inside a dialog (`group-data-dlg/dlg:` variants) -->
    <section
      data-testid="dlg"
      ref="box"
      data-dlg
      class="group/dlg flex max-h-[calc(100dvh-48px)] max-w-full flex-col overflow-hidden rounded-dlg border border-line bg-card text-15 shadow-[0_24px_64px_var(--sh-25)] max-[760px]:max-h-[90vh] max-[760px]:w-full! max-[760px]:rounded-t-dlg max-[760px]:rounded-b-none max-[760px]:border-b-0"
      role="dialog"
      aria-modal="true"
      :aria-label="title"
      :style="{ width: `${width ?? 600}px` }"
    >
      <div
        :class="[
          'flex flex-none items-start gap-2.5 pt-3 pr-3 pl-5 max-[760px]:pt-2.5 max-[760px]:pl-4',
          steps ? 'pb-3' : 'border-b border-line pb-2.5 max-[760px]:pb-2',
        ]"
      >
        <div class="min-w-0 flex-1">
          <b class="block pt-0.5 text-17">{{ title }}</b
          ><span
            v-if="hint"
            class="mt-1 block text-13 text-ink-3"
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
        data-testid="dialog-steps"
        class="m-0 flex flex-none list-none items-center gap-2.5 border-b border-line px-6 pt-0 pb-3.5 text-14 max-[760px]:gap-1.5 max-[760px]:px-4.5 max-[760px]:pb-3 max-[760px]:text-13"
        :aria-label="t('kit.steps')"
      >
        <template
          v-for="(s, i) in stepView"
          :key="s.label"
        >
          <li
            v-if="i"
            :class="['h-0.5 min-w-4 flex-[0_1_88px] max-[760px]:flex-[1_1_12px]', s.bar]"
            aria-hidden="true"
          />
          <li
            :aria-current="s.cur ? 'step' : undefined"
            :class="['flex items-center gap-2 font-semibold whitespace-nowrap', s.fg]"
          >
            <span
              :class="['grid size-6 place-items-center rounded-full text-12 font-bold', s.num]"
              >{{ s.mark }}</span
            >{{ s.label }}
          </li>
        </template>
      </ol>
      <div
        data-sec
        class="group/sec flex min-h-0 flex-[1_1_auto] flex-col gap-3.5 overflow-y-auto border-b-0 px-5 py-3.5 max-[760px]:px-4 max-[760px]:py-3"
      >
        <slot />
      </div>
      <div
        v-if="$slots.foot"
        data-slot="foot"
        class="flex flex-none items-center gap-2 rounded-b-card bg-hover px-5 py-2.5 max-[760px]:px-4"
      >
        <slot name="foot" />
      </div>
    </section>
  </div>
</template>
