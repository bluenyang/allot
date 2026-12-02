<script setup lang="ts">
// 작은 막대 (board .kcol, 잔액 예상): one bar per month, this month in the brand colour (or `current`, the colour a page
// gives it), the months ahead neutral; the month under each bar; each bar's tooltip on hover or Tab.
import { computed } from 'vue'
import { vTip } from '../../lib/tooltip'

const props = defineProps<{ bars: readonly { label: string; value: number; tip: string; current?: boolean }[]; label: string; width?: string; current?: string }>()
const max = computed(() => Math.max(1, ...props.bars.map((b) => b.value)))
</script>

<template>
  <div :style="{ width: width ?? '300px' }">
    <div role="group" :aria-label="label" style="display:flex;align-items:flex-end;gap:3px;height:74px">
      <span v-for="b in bars" :key="b.label" v-tip="b.tip" class="kcol" tabindex="0" role="img" :aria-label="b.tip">
        <i :style="{ height: `${Math.max(4, Math.round((52 * b.value) / max))}px`, background: b.current ? (current ?? 'var(--brand)') : 'var(--c-none)' }" />
        <small :style="{ fontSize: '11px', lineHeight: '14px', color: b.current ? (current ?? 'var(--brand)') : 'var(--ink-3)', fontWeight: b.current ? 800 : 600 }">{{ b.label }}</small>
      </span>
    </div>
  </div>
</template>
