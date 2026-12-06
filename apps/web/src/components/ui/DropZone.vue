<script setup lang="ts">
// 파일 놓는 곳 (board .drop): drop a file on it or press it to pick one. `accept` limits the file types.
import { ref } from 'vue'

import Icon from './Icon.vue'

defineProps<{ title: string; hint?: string; accept?: string }>()
const emit = defineEmits<{ files: [files: File[]] }>()
const input = ref<HTMLInputElement | null>(null)
const take = (l: FileList | null | undefined) => {
  if (l?.length) emit('files', [...l])
}
</script>

<template>
  <button
    class="flex min-h-33 w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[10px] border-2 border-dashed border-line-2 bg-panel p-4.5 text-center text-ink-2 hover:border-brand hover:bg-sel"
    type="button"
    :aria-label="title"
    @click="input?.click()"
    @dragover.prevent
    @drop.prevent="take($event.dataTransfer?.files)"
  >
    <Icon
      name="upload"
      class="size-6.5 text-brand"
    /><b class="text-15 text-ink">{{ title }}</b
    ><span
      v-if="hint"
      class="text-12 text-ink-3 group-data-dlg/dlg:text-13"
      >{{ hint }}</span
    >
    <input
      ref="input"
      type="file"
      :accept="accept"
      hidden
      @change="take(($event.target as HTMLInputElement).files)"
    />
  </button>
</template>
