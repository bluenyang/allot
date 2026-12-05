<script setup lang="ts">
// 체크 목록 (the kit's check box list; board 고르기 칸 style): several choices as rows with a check box, a name and a line
// under it. A row with `why` cannot be ticked: it is shown faint, off (aria-disabled), and its line says why in the warning
// ink. The model is the list of ticked ids; a ticked row that is off stays ticked (it is only not changed here). Each row
// is a button with role checkbox; the list is a group named by `label` or `labelledby`.
defineProps<{
  items: readonly { id: string; label: string; sub?: string; why?: string }[]
  label?: string
  labelledby?: string
}>()
const model = defineModel<readonly string[]>({ required: true })
function toggle(id: string, why?: string) {
  if (why) return
  model.value = model.value.includes(id)
    ? model.value.filter((x) => x !== id)
    : [...model.value, id]
}
</script>

<template>
  <div
    class="flex flex-col gap-1.5"
    role="group"
    :aria-label="labelledby ? undefined : label"
    :aria-labelledby="labelledby"
  >
    <button
      v-for="x in items"
      :key="x.id"
      type="button"
      role="checkbox"
      :class="[
        'flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-[9px] border px-3 py-1.5 text-left text-ink [font:inherit] aria-disabled:cursor-not-allowed aria-disabled:bg-hover aria-disabled:text-ink-3 [&:hover:not([aria-disabled=true])]:border-line-2',
        model.includes(x.id) ? 'border-brand bg-sel' : 'border-line bg-card',
      ]"
      :aria-checked="model.includes(x.id) ? 'true' : 'false'"
      :aria-disabled="x.why ? 'true' : undefined"
      :data-name="x.label"
      @click="toggle(x.id, x.why)"
    >
      <span
        :class="[
          'grid size-5 flex-none place-items-center rounded-[5px] border-2 text-on-brand',
          model.includes(x.id) ? 'border-brand bg-brand' : 'border-line-2 bg-field',
        ]"
        aria-hidden="true"
        ><svg
          v-if="model.includes(x.id)"
          viewBox="0 0 16 16"
          width="14"
          height="14"
        >
          <path
            d="M3 8.5l3 3 7-7"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          /></svg
      ></span>
      <span class="flex min-w-0 flex-1 flex-col"
        ><b class="text-14 font-semibold wrap-anywhere">{{ x.label }}</b
        ><small
          v-if="x.why"
          class="text-12 wrap-anywhere text-warn-ink"
          >{{ x.why }}</small
        ><small
          v-else-if="x.sub"
          class="text-12 wrap-anywhere text-ink-3"
          >{{ x.sub }}</small
        ></span
      >
    </button>
  </div>
</template>
