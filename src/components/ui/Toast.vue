<script setup lang="ts">
// 알림 띠 (board .toast): a dark band at the bottom middle (on a phone above the bottom bar): a check, the text, one
// link or one undo button, and close.
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import { t } from '../../i18n'
import Icon from './Icon.vue'
import IconButton from './IconButton.vue'

defineProps<{
  text: string
  link?: { label: string; to: RouteLocationRaw }
  action?: string
  error?: boolean
}>()
defineEmits<{ action: []; close: [] }>()
</script>

<template>
  <div
    class="toast"
    :role="error ? 'alert' : 'status'"
  >
    <Icon
      v-if="!error"
      name="check"
    /><span style="flex: 1">{{ text }}</span>
    <RouterLink
      v-if="link"
      :to="link.to"
      >{{ link.label }}</RouterLink
    >
    <button
      v-if="action"
      class="btn sm"
      type="button"
      @click="$emit('action')"
    >
      <Icon name="undo" />{{ action }}
    </button>
    <IconButton
      icon="x"
      sm
      :label="t('kit.closeToast')"
      @click="$emit('close')"
    />
  </div>
</template>
