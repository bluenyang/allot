<script setup lang="ts">
// 금액 칸 (board .money): ₩ in front, the amount right-aligned in won, thousands grouped while typing
// (src/lib/money-input.ts: every value a number field took is still taken). The model is the number, or null when empty.
import { ref, watch } from 'vue'
import { groupMoney, moneyText, moneyValue, parseMoney, sameMoney } from '../../lib/money-input'

defineProps<{ id?: string; describedby?: string; label?: string }>()
const model = defineModel<number | null>({ required: true })
const text = ref(moneyText(model.value))
const bad = ref(false)
watch(model, (v) => { if (!sameMoney(text.value, v)) text.value = moneyText(v) })
function input(e: Event) {
  const raw = (e.target as HTMLInputElement).value
  text.value = groupMoney(raw)
  const p = parseMoney(text.value)
  bad.value = p.kind === 'bad'
  model.value = moneyValue(p, null) as number | null
}
</script>

<template>
  <div class="money"><span aria-hidden="true">₩</span><input :id="id" type="text" inputmode="numeric" :value="text" :aria-label="label" :aria-describedby="describedby"
    :aria-invalid="bad ? 'true' : undefined" @input="input"></div>
</template>
