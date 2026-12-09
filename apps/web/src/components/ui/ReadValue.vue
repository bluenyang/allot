<script setup lang="ts">
// 읽기 칸 (board .ro2): a value that cannot be changed here, shown in a pale box.
</script>

<template>
  <span
    class="inline-flex h-8.5 items-center gap-2 rounded-[8px] border border-line bg-hover px-3 py-0 text-13 font-semibold text-label [[data-setline]>&]:min-w-0 [[data-setline]>&]:flex-1"
    ><slot
  /></span>
</template>
