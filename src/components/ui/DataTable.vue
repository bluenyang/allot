<script setup lang="ts" generic="R extends Record<string, unknown>">
import { computed } from 'vue'
// 표 (board .tbl): a plain table in a card; numbers right-aligned in tabular figures. A cell's look comes from the
// `cell` slot (e.g. a coloured difference). One column may be `fill`: the flexible one, its name cut with … (rule 9);
// the others keep their width (no wrap). `act`: the row actions' column (RowActions). `cards`: on a phone the rows are
// row cards (rule 8): the name and the actions on the first line, the other columns with their labels under them — no sideways
// scroll of the page.
const props = defineProps<{
  columns: readonly {
    key: keyof R & string
    label: string
    right?: boolean
    strong?: boolean
    fill?: boolean
    act?: boolean
  }[]
  rows: readonly R[]
  rowKey: keyof R & string
  cards?: boolean
}>()
const fill = computed(() => props.columns.some((c) => c.fill))
</script>

<template>
  <div
    class="card rounded-card border border-line bg-card"
    style="overflow: hidden"
  >
    <div class="overflow-x-auto">
      <table
        class="w-full border-collapse text-14"
        :class="['tbl', { 'phc max-[760px]:block': cards }]"
      >
        <thead class="max-[760px]:[.tbl.phc_&]:hidden">
          <tr
            class="max-[760px]:[.tbl.phc_&]:flex max-[760px]:[.tbl.phc_&]:flex-wrap max-[760px]:[.tbl.phc_&]:items-center max-[760px]:[.tbl.phc_&]:gap-x-3.5 max-[760px]:[.tbl.phc_&]:gap-y-1 max-[760px]:[.tbl.phc_&]:border-b max-[760px]:[.tbl.phc_&]:border-b-pale max-[760px]:[.tbl.phc_&]:px-3.5 max-[760px]:[.tbl.phc_&]:py-3 max-[760px]:[.tbl.phc_&]:after:order-1 max-[760px]:[.tbl.phc_&]:after:h-0 max-[760px]:[.tbl.phc_&]:after:[flex-basis:100%] max-[760px]:[.tbl.phc_&]:last:[border-bottom:0]"
          >
            <th
              class="border-b border-b-line px-4 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
              v-for="c in columns"
              :key="c.key"
              scope="col"
              :class="{ 'r text-right!': c.right }"
            >
              <span
                v-if="c.act"
                class="absolute h-0.25 w-0.25 overflow-hidden whitespace-nowrap [clip:rect(0_0_0_0)]"
                >{{ c.label }}</span
              ><template v-else>{{ c.label }}</template>
            </th>
          </tr>
        </thead>
        <tbody class="max-[760px]:[.tbl.phc_&]:block">
          <tr
            class="max-[760px]:[.tbl.phc_&]:flex max-[760px]:[.tbl.phc_&]:flex-wrap max-[760px]:[.tbl.phc_&]:items-center max-[760px]:[.tbl.phc_&]:gap-x-3.5 max-[760px]:[.tbl.phc_&]:gap-y-1 max-[760px]:[.tbl.phc_&]:border-b max-[760px]:[.tbl.phc_&]:border-b-pale max-[760px]:[.tbl.phc_&]:px-3.5 max-[760px]:[.tbl.phc_&]:py-3 max-[760px]:[.tbl.phc_&]:after:order-1 max-[760px]:[.tbl.phc_&]:after:h-0 max-[760px]:[.tbl.phc_&]:after:[flex-basis:100%] max-[760px]:[.tbl.phc_&]:last:[border-bottom:0]"
            v-for="r in rows"
            :key="String(r[rowKey])"
          >
            <td
              class="border-b border-b-pale px-4 py-3 align-middle first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5 max-[760px]:[.tbl.phc_&]:block max-[760px]:[.tbl.phc_&]:border-0 max-[760px]:[.tbl.phc_&]:p-0! max-[760px]:[.tbl.phc_&]:text-left max-[760px]:[.tbl.phc_&]:data-[l]:flex max-[760px]:[.tbl.phc_&]:data-[l]:min-w-0 max-[760px]:[.tbl.phc_&]:data-[l]:items-baseline max-[760px]:[.tbl.phc_&]:[&:not(.nmc)]:[&:not(.act)]:order-2 max-[760px]:[.tbl.phc_&]:[&:not(.nmc)]:[&:not(.act)]:[flex:0_1_auto] max-[760px]:[.tbl.phc_&]:[&:not(.nmc)]:[&:not(.act)]:text-13 max-[760px]:[.tbl.phc_&]:[&:not(:empty)]:data-[l]:before:mr-1.5 max-[760px]:[.tbl.phc_&]:[&:not(:empty)]:data-[l]:before:text-12 max-[760px]:[.tbl.phc_&]:[&:not(:empty)]:data-[l]:before:font-semibold max-[760px]:[.tbl.phc_&]:[&:not(:empty)]:data-[l]:before:text-ink-3 max-[760px]:[.tbl.phc_&]:[&:not(:empty)]:data-[l]:before:content-[attr(data-l)]"
              v-for="c in columns"
              :key="c.key"
              :class="{
                'r text-right': c.right,
                'tabular-nums': c.right,
                'nmc w-full max-w-0 max-[760px]:[.tbl.phc_&]:w-auto max-[760px]:[.tbl.phc_&]:max-w-none max-[760px]:[.tbl.phc_&]:min-w-0 max-[760px]:[.tbl.phc_&]:[flex:1_1_0]':
                  c.fill,
                'whitespace-nowrap': fill && !c.fill,
                'act max-[760px]:[.tbl.phc_&]:ml-auto max-[760px]:[.tbl.phc_&]:flex-none': c.act,
              }"
              :data-l="c.fill || c.act ? undefined : c.label"
              :style="c.strong ? { fontWeight: 600 } : undefined"
            >
              <slot
                name="cell"
                :row="r"
                :col="c.key"
                >{{ r[c.key] }}</slot
              >
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
