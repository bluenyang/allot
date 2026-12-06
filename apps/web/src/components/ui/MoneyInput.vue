<script setup lang="ts">
// 금액 칸 (board .money): ₩ in front, the amount right-aligned in won, thousands grouped while typing
// (src/lib/money-input.ts: every value a number field took is still taken). The model is the number, or null when empty.
// `prefix` replaces ₩ ('' = none), `suffix` goes after the number (e.g. '%'), `decimal` asks for a keypad with a point.
import { ref, watch } from 'vue'

import { groupMoney, moneyText, moneyValue, parseMoney, sameMoney } from '../../lib/money-input'

withDefaults(
  defineProps<{
    id?: string
    describedby?: string
    label?: string
    prefix?: string
    suffix?: string
    decimal?: boolean
  }>(),
  { prefix: '₩' },
)
const ADDON = 'flex h-full items-center border-line bg-hover px-2.5 py-0 text-13 text-ink-2'
const model = defineModel<number | null>({ required: true })
const text = ref(moneyText(model.value))
const bad = ref(false)
watch(model, (v) => {
  if (!sameMoney(text.value, v)) text.value = moneyText(v)
})
function input(e: Event) {
  const raw = (e.target as HTMLInputElement).value
  text.value = groupMoney(raw)
  const p = parseMoney(text.value)
  bad.value = p.kind === 'bad'
  model.value = moneyValue(p, null) as number | null
}
</script>

<template>
  <div class="flex h-11 items-center overflow-hidden rounded-[10px] border border-line bg-field">
    <span
      v-if="prefix"
      aria-hidden="true"
      :class="ADDON + ' border-r'"
      >{{ prefix }}</span
    ><input
      class="h-full min-w-0 flex-1 border-0 bg-transparent px-2.5 py-0 text-right text-15 font-semibold text-ink tabular-nums outline-none group-data-dlg/dlg:text-17"
      :id="id"
      type="text"
      :inputmode="decimal ? 'decimal' : 'numeric'"
      :value="text"
      :aria-label="label"
      :aria-describedby="describedby"
      :aria-invalid="bad ? 'true' : undefined"
      @input="input"
    /><span
      v-if="suffix"
      :class="ADDON + ' border-l'"
      aria-hidden="true"
      >{{ suffix }}</span
    >
  </div>
</template>
