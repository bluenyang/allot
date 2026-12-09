<script setup lang="ts">
// 상자 구획 (board .sec): a part of the info panel: a small title (h3) and something on its right (a count). `help`: its
// explanation as the ? tooltip after the title, as Card's.
import HelpButton from './HelpButton.vue'

defineProps<{ title: string; help?: string }>()
</script>

<template>
  <div
    data-sec
    class="group/sec flex flex-col gap-2 border-b border-pale px-3.5 py-2.5"
  >
    <div
      data-testid="sh"
      class="flex items-baseline justify-between gap-2.5"
    >
      <h3
        class="m-0 text-12 font-semibold text-ink-3 group-data-dlg/dlg:text-14 group-data-dlg/dlg:text-label group-data-fpanel/fpanel:text-13 group-data-fpanel/fpanel:text-label"
      >
        {{ title
        }}<HelpButton
          v-if="help"
          :text="help"
        />
      </h3>
      <slot name="right" />
    </div>
    <slot />
  </div>
</template>
