<script setup lang="ts">
// 할 일 (board .todo): something that must be done, with its action: the alert icon, the name, the reason in red.
import Icon from './Icon.vue'

defineProps<{ title: string; reason: string }>()
</script>

<template>
  <div class="todo">
    <Icon name="alert" /><span style="flex: 1; min-width: 0"
      ><b>{{ title }}</b
      ><small style="display: block; font-size: 12px; color: var(--warn-ink)">{{
        reason
      }}</small></span
    ><slot />
  </div>
</template>
