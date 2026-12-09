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
      'block h-11 w-full rounded-[10px] border border-line bg-field px-3.5 py-0 text-ink group-data-cppop/cppop:h-9.5! group-data-cppop/cppop:text-14! group-data-dlg/dlg:px-3 group-data-dlg/dlg:text-15 group-data-lbody/lbody:px-3 group-data-lbody/lbody:text-15 group-data-pwbox/pwbox:pr-12 group-data-spsearch/spsearch:w-45 group-data-cppop/cppop:aria-invalid:border-warn-ink max-[760px]:group-data-spsearch/spsearch:w-full [[data-setline]>&]:min-w-0 [[data-setline]>&]:flex-1',
      mono && 'font-mono group-data-sethl/sethl:mr-1.5 group-data-sethl/sethl:text-ink-3',
    ]"
    :type="type ?? 'text'"
    :placeholder="placeholder"
    :aria-invalid="invalid ? 'true' : undefined"
    :aria-describedby="describedby"
    :autocomplete="autocomplete"
    :maxlength="maxlength"
  />
</template>
