<script setup lang="ts">
// 바뀐 항목 표 (spec 022 R-4; 대기 중인 변경's rows and 변경 내역's detail): one line per field — its name, the value before
// and after. An added row has no before (—), a removed one no after; `sig` marks a value to look at (an unverified
// receipt) in the brand ink. `data-field` keeps the stored field name.
defineProps<{
  head: readonly [string, string, string]
  rows: readonly { k: string; label: string; b: string; a: string; sig?: boolean }[]
  label?: string
}>()
</script>

<template>
  <div class="tw">
    <table
      class="tbl ctbl"
      :aria-label="label"
    >
      <thead>
        <tr>
          <th scope="col">{{ head[0] }}</th>
          <th scope="col">{{ head[1] }}</th>
          <th scope="col">{{ head[2] }}</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="r in rows"
          :key="r.k"
        >
          <th
            scope="row"
            :data-field="r.k"
          >
            {{ r.label }}
          </th>
          <td class="bef num">{{ r.b }}</td>
          <td
            class="aft num"
            :style="r.sig ? { color: 'var(--brand)' } : undefined"
          >
            {{ r.a }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
