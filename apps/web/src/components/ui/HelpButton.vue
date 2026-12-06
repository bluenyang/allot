<script setup lang="ts">
import { t } from '../../i18n'
import { vTip } from '../../lib/tooltip'
// 물음표 도움말 (board .qhelp): a small round ? button after a label; its short explanation is the drawn tooltip.
import Icon from './Icon.vue'

defineProps<{ text: string; label?: string }>()
</script>

<template>
  <button
    v-tip="text"
    class="ml-1 inline-grid size-6 cursor-[help] place-items-center rounded-full border-0 bg-transparent p-0 align-[-6px] text-ink-3 hover:bg-pale hover:text-ink focus-visible:bg-pale focus-visible:text-ink **:data-ic:size-4"
    type="button"
    :aria-label="label ?? t('kit.help')"
  >
    <Icon name="help" />
  </button>
</template>
