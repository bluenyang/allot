<script setup lang="ts">
// 글자 버튼 (board .lnkbtn): an action that reads as text, underlined brand.
defineEmits<{ click: [e: MouseEvent] }>()
</script>

<template>
  <button
    class="cursor-pointer border-0 bg-transparent p-0 font-semibold text-[inherit] text-brand underline underline-offset-2"
    type="button"
    @click="$emit('click', $event)"
  >
    <slot />
  </button>
</template>
