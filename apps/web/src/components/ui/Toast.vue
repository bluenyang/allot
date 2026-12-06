<script setup lang="ts">
// 알림 띠 (board .toast): a dark band at the bottom middle (on a phone above the bottom bar): a check, the text, one
// link or one undo button, and close.
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import { t } from '../../i18n'
import Button from './Button.vue'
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
    data-toast
    class="group/toast fixed bottom-6 left-[50%] z-90 flex max-w-[calc(100%-32px)] min-w-75 [transform:translateX(-50%)] items-center gap-2.5 rounded-[10px] bg-tip py-2 pr-2 pl-3.5 text-14 text-tip-ink shadow-[0_12px_32px_var(--sh-25)] max-[760px]:bottom-21 max-[760px]:min-w-0"
    :role="error ? 'alert' : 'status'"
  >
    <Icon
      v-if="!error"
      name="check"
      class="text-toast-ic"
    /><span class="flex-1">{{ text }}</span>
    <RouterLink
      v-if="link"
      :to="link.to"
      class="font-bold whitespace-nowrap text-toast-ic"
      >{{ link.label }}</RouterLink
    >
    <Button
      v-if="action"
      sm
      icon="undo"
      @click="$emit('action')"
      >{{ action }}</Button
    >
    <IconButton
      icon="x"
      sm
      :label="t('kit.closeToast')"
      @click="$emit('close')"
    />
  </div>
</template>
