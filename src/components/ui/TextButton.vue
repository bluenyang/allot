<script setup lang="ts">
// 글자 버튼 (board .lnkbtn): an action that reads as text, underlined brand.
defineEmits<{ click: [e: MouseEvent] }>()
</script>

<template>
  <button
    class="lnkbtn"
    type="button"
    @click="$emit('click', $event)"
  >
    <slot />
  </button>
</template>
