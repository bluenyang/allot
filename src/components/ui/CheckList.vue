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
    class="ckl"
    role="group"
    :aria-label="labelledby ? undefined : label"
    :aria-labelledby="labelledby"
  >
    <button
      v-for="x in items"
      :key="x.id"
      type="button"
      role="checkbox"
      :class="['ckr', { on: model.includes(x.id) }]"
      :aria-checked="model.includes(x.id) ? 'true' : 'false'"
      :aria-disabled="x.why ? 'true' : undefined"
      :data-name="x.label"
      @click="toggle(x.id, x.why)"
    >
      <span
        class="ckb"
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
      <span class="ckt"
        ><b>{{ x.label }}</b
        ><small
          v-if="x.why"
          class="why"
          >{{ x.why }}</small
        ><small v-else-if="x.sub">{{ x.sub }}</small></span
      >
    </button>
  </div>
</template>
