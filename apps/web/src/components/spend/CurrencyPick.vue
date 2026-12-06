<script setup lang="ts">
// The currency of an amount (spec 013 S-23), with the kit's parts: up to five choices the segmented control it was
// (KRW | USD); more choices a drawn select, so a long list fits beside the amount. Every code offered is the caller's.
import { computed } from 'vue'

import Dropdown from '../ui/Dropdown.vue'
import Seg from '../ui/Seg.vue'

const props = defineProps<{ options: readonly { id: string; label: string }[]; label: string }>()
const model = defineModel<string>({ required: true })
const list = computed(() => props.options.map((o) => [o.id, o.label] as const))
</script>

<template>
  <Seg
    class="group-data-dlg/dlg:flex group-data-dlg/dlg:w-full"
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
