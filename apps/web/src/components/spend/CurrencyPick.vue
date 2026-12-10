<script setup lang="ts">
// The currency of an amount (spec 013 S-23), with the kit's parts: up to five choices the segmented control it was
// (KRW | USD); more choices a drawn select, so a long list fits beside the amount. Every code offered is the caller's.
// Beside the amount it keeps its own width: a dialog stretches a Seg to its row, and in the amount's row that left the
// amount field no width at all (the user, 2026-12-10: "금액 란이 없는데?"); each choice takes its own label's width,
// on one line (그대로 · Unchanged among KRW · USD).
import { computed } from 'vue'

import Dropdown from '../ui/Dropdown.vue'
import Seg from '../ui/Seg.vue'

const props = defineProps<{ options: readonly { id: string; label: string }[]; label: string }>()
const model = defineModel<string>({ required: true })
const list = computed(() => props.options.map((o) => [o.id, o.label] as const))
</script>

<template>
  <Seg
    class="flex-none *:flex-auto! *:whitespace-nowrap group-data-dlg/dlg:w-auto!"
    v-if="props.options.length <= 5"
    v-model="model"
    :items="props.options"
    :label="props.label"
  />
  <Dropdown
    v-else
    v-model="model"
    :options="list"
    :title="props.label"
    sm
    width="104px"
  />
</template>
