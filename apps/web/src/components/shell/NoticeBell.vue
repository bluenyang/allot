<script setup lang="ts">
// 알림 종 (spec 013 S-20, spec 022): the bell button with the number of unread notices on it as a warning badge; it opens
// the notice dialog (NoticeDialog.vue). The count is the one every bell shows (src/lib/notice-store.ts).
import { t } from '../../i18n'
import { unread } from '../../lib/notice-store'
import IconButton from '../ui/IconButton.vue'

defineEmits<{ click: [] }>()
</script>

<template>
  <span class="relative inline-flex flex-none">
    <IconButton
      icon="bell"
      aria-haspopup="dialog"
      :label="t('shell.noticeBell', { n: unread })"
      :tip="t('shell.notifications')"
      @click="$emit('click')"
    />
    <span
      v-if="unread"
      class="pointer-events-none absolute -top-0.5 -right-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-full border-2 border-card bg-warn-ink px-1 text-11 leading-none font-bold text-on-warn tabular-nums"
      aria-hidden="true"
      >{{ unread > 99 ? '99+' : unread }}</span
    >
  </span>
</template>
