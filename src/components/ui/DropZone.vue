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
    class="drop"
    type="button"
    :aria-label="title"
    style="width: 100%"
    @click="input?.click()"
    @dragover.prevent
    @drop.prevent="take($event.dataTransfer?.files)"
  >
    <Icon name="upload" /><b>{{ title }}</b
    ><span
      v-if="hint"
      class="hint"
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
