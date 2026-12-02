<script setup lang="ts">
// A row of KPI tiles (spec 019 S-6, kit `.kpis` / `.wk`): three or four equal columns; one per line on a phone.
defineProps<{ n?: 3 | 4; label?: string }>()
</script>

<template>
  <div class="kpis" :style="{ '--n': n ?? 3 }" role="group" :aria-label="label"><slot /></div>
</template>

<style>
.kpis{display:grid;grid-template-columns:repeat(var(--n,3),minmax(0,1fr));gap:10px}
@media (max-width:760px){.kpis{grid-template-columns:1fr;gap:6px}}
</style>
