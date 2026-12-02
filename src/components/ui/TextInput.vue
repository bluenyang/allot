<script setup lang="ts">
// 입력칸 (board .in): 40px outside a dialog, 44px (15px text) inside one (kit.css). `rows` makes it a textarea.
defineProps<{ id?: string; placeholder?: string; type?: string; rows?: number; invalid?: boolean; describedby?: string; autocomplete?: string; mono?: boolean; maxlength?: number }>()
const model = defineModel<string>({ required: true })
</script>

<template>
  <textarea v-if="rows" :id="id" v-model="model" :class="['in', { mono }]" :rows="rows" :placeholder="placeholder" :aria-invalid="invalid ? 'true' : undefined"
    :aria-describedby="describedby" style="height:auto;min-height:64px;padding:8px 10px" />
  <input v-else :id="id" v-model="model" :class="['in', { mono }]" :type="type ?? 'text'" :placeholder="placeholder" :aria-invalid="invalid ? 'true' : undefined"
    :aria-describedby="describedby" :autocomplete="autocomplete" :maxlength="maxlength">
</template>
