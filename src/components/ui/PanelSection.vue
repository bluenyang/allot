<script setup lang="ts">
// 상자 구획 (board .sec): a part of the info panel: a small title (h3) and something on its right (a count). `help`: its
// explanation as the ? tooltip after the title, as Card's.
import HelpButton from './HelpButton.vue'

defineProps<{ title: string; help?: string }>()
</script>

<template>
  <div class="sec">
    <div class="sh">
      <h3>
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
