<script setup lang="ts">
import { t } from '../../i18n'
import { vTip } from '../../lib/tooltip'
// 테마 스위치 (spec 022 R-3): 라이트 · 다크 · 시스템 as radios in a pale track, each with its icon and drawn tooltip.
// `compact`: icons only (the phone head). The caller saves the choice.
import Icon from './Icon.vue'
import type { IconName } from './icons'

type Mode = 'light' | 'dark' | 'system'
defineProps<{ compact?: boolean }>()
const model = defineModel<Mode>({ required: true })
const MODES: { id: Mode; icon: IconName }[] = [
  { id: 'light', icon: 't-sun' },
  { id: 'dark', icon: 't-moon' },
  { id: 'system', icon: 't-monitor' },
]
function key(e: KeyboardEvent) {
  const i = MODES.findIndex((m) => m.id === model.value)
  const step =
    e.key === 'ArrowRight' || e.key === 'ArrowDown'
      ? 1
      : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
        ? -1
        : 0
  if (!step) return
  e.preventDefault()
  const next = MODES[(i + step + MODES.length) % MODES.length]!
  model.value = next.id
  ;(
    (e.currentTarget as HTMLElement).querySelectorAll('button')[MODES.indexOf(next)] as
      | HTMLElement
      | undefined
  )?.focus()
}
</script>

<template>
  <div
    :class="['kthm', { compact }]"
    role="radiogroup"
    :aria-label="t('shell.theme')"
    @keydown="key"
  >
    <button
      v-for="m in MODES"
      :key="m.id"
      v-tip="t(`shell.themeTips.${m.id}`)"
      type="button"
      role="radio"
      :aria-checked="model === m.id ? 'true' : 'false'"
      :tabindex="model === m.id ? 0 : -1"
      :aria-label="compact ? t(`shell.themeTips.${m.id}`) : undefined"
      :class="{ on: model === m.id }"
      @click="model = m.id"
    >
      <Icon
        :name="m.icon"
        :size="14"
        :stroke="2"
      /><span v-if="!compact">{{ t(`shell.themeModes.${m.id}`) }}</span>
    </button>
  </div>
</template>
