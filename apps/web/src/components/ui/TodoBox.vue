<script setup lang="ts">
// 할 일 (board .todo): something that must be done, with its action: the alert icon, the name, the reason in red.
import Icon from './Icon.vue'

defineProps<{ title: string; reason: string }>()
</script>

<template>
  <div
    class="flex items-center gap-2.5 rounded-[10px] border border-todo-line bg-todo px-3 py-2.5 text-13"
  >
    <Icon
      name="alert"
      class="text-warn-ink"
    /><span class="min-w-0 flex-1"
      ><b>{{ title }}</b><small class="block text-12 text-warn-ink">{{ reason }}</small></span
    ><slot />
  </div>
</template>
