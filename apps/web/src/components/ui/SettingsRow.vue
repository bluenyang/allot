<script setup lang="ts">
// 설정 줄 (board .srow): the name and its explanation on the left, the control on the right; it applies at once.
defineProps<{ title: string; desc?: string; titleId?: string }>()
</script>

<template>
  <div
    data-srow
    class="group/srow flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-pale px-4.5 py-3.5 group-data-dlg/dlg:px-0 group-data-dlg/dlg:py-3 max-[760px]:px-3.5 max-[760px]:py-3"
  >
    <div class="flex min-w-0 flex-[1_1_220px] flex-col gap-0.5 group-data-col/srow:flex-none">
      <b
        :id="titleId"
        class="text-14 font-semibold"
        >{{ title }}</b
      ><small
        v-if="desc"
        class="text-12 leading-[1.45] text-ink-3"
        >{{ desc }}</small
      >
    </div>
    <div
      class="flex min-w-0 flex-[0_1_auto] flex-wrap items-center justify-end gap-2 group-data-col/srow:justify-start max-[760px]:w-full max-[760px]:justify-start"
    >
      <slot />
    </div>
  </div>
</template>
