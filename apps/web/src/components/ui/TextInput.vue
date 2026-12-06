<script setup lang="ts">
// 입력칸 (board .in): 40px outside a dialog, 44px (15px text) inside one (kit.css). Several lines: TextArea.
defineProps<{
  id?: string
  placeholder?: string
  type?: string
  invalid?: boolean
  describedby?: string
  autocomplete?: string
  mono?: boolean
  maxlength?: number
}>()
const model = defineModel<string>({ required: true })
</script>

<template>
  <input
    :id="id"
    v-model="model"
    :class="[
      'block h-11 w-full rounded-[10px] border border-line bg-field px-3.5 py-0 text-ink group-data-dlg/dlg:px-3 group-data-dlg/dlg:text-15 [.cppop_&]:h-9.5! [.cppop_&]:text-14! [.cppop_&]:aria-invalid:border-warn-ink [.lbody_&]:px-3 [.lbody_&]:text-15 [.pwbox_&]:pr-12 [.setline>&]:min-w-0 [.setline>&]:flex-1 [.spsearch_&]:w-45 max-[760px]:[.spsearch_&]:w-full',
      mono && 'font-mono [.sethl_&]:mr-1.5 [.sethl_&]:text-ink-3',
    ]"
    :type="type ?? 'text'"
    :placeholder="placeholder"
    :aria-invalid="invalid ? 'true' : undefined"
    :aria-describedby="describedby"
    :autocomplete="autocomplete"
    :maxlength="maxlength"
  />
</template>
