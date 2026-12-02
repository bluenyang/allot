<script setup lang="ts" generic="R extends Record<string, unknown>">
// 표 (board .tbl): a plain table in a card; numbers right-aligned in tabular figures. A cell's look comes from the
// `cell` slot (e.g. a coloured difference).
defineProps<{ columns: readonly { key: keyof R & string; label: string; right?: boolean; strong?: boolean }[]; rows: readonly R[]; rowKey: keyof R & string }>()
</script>

<template>
  <div class="card" style="overflow:hidden"><div class="tw"><table class="tbl">
    <thead><tr><th v-for="c in columns" :key="c.key" scope="col" :class="{ r: c.right }">{{ c.label }}</th></tr></thead>
    <tbody>
      <tr v-for="r in rows" :key="String(r[rowKey])">
        <td v-for="c in columns" :key="c.key" :class="{ r: c.right, num: c.right }" :style="c.strong ? { fontWeight: 600 } : undefined"><slot name="cell" :row="r" :col="c.key">{{ r[c.key] }}</slot></td>
      </tr>
    </tbody>
  </table></div></div>
</template>
