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
    class="qhelp"
    type="button"
    :aria-label="label ?? t('kit.help')"
  >
    <Icon name="help" />
  </button>
</template>
