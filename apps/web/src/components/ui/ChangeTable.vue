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
  <div class="overflow-x-auto">
    <table
      class="w-full border-collapse text-13"
      :aria-label="label"
    >
      <thead>
        <tr>
          <th
            class="border-b border-b-line px-3 py-2 text-left text-12 font-semibold wrap-anywhere whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
            scope="col"
          >
            {{ head[0] }}
          </th>
          <th
            class="border-b border-b-line px-3 py-2 text-left text-12 font-semibold wrap-anywhere whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
            scope="col"
          >
            {{ head[1] }}
          </th>
          <th
            class="border-b border-b-line px-3 py-2 text-left text-12 font-semibold wrap-anywhere whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
            scope="col"
          >
            {{ head[2] }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="r in rows"
          :key="r.k"
        >
          <th
            class="border-b border-b-pale px-3 py-2 text-left text-13 font-medium wrap-anywhere whitespace-normal text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
            scope="row"
            :data-field="r.k"
          >
            {{ r.label }}
          </th>
          <td
            class="border-b border-b-pale px-3 py-2 align-middle wrap-anywhere text-ink-3 tabular-nums group-data-pcard/pcard:px-2.5 group-data-pcard/pcard:py-2 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
          >
            {{ r.b }}
          </td>
          <td
            :class="r.sig ? 'text-brand' : undefined"
            class="border-b border-b-pale px-3 py-2 align-middle font-semibold wrap-anywhere tabular-nums group-data-pcard/pcard:px-2.5 group-data-pcard/pcard:py-2 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
          >
            {{ r.a }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
