<script setup lang="ts" generic="R extends Record<string, unknown>">
import { computed } from 'vue'
// 표 (board table): a plain table in a card; numbers right-aligned in tabular figures. A cell's look comes from the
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
    data-card
    class="group/card overflow-hidden rounded-card border border-line bg-card"
  >
    <div class="overflow-x-auto">
      <table
        class="group/phc w-full border-collapse text-14"
        :class="{ 'max-[760px]:block': cards }"
        :data-phc="cards || undefined"
      >
        <thead class="max-[760px]:group-data-phc/phc:hidden">
          <tr
            class="max-[760px]:group-data-phc/phc:flex max-[760px]:group-data-phc/phc:flex-wrap max-[760px]:group-data-phc/phc:items-center max-[760px]:group-data-phc/phc:gap-x-3.5 max-[760px]:group-data-phc/phc:gap-y-1 max-[760px]:group-data-phc/phc:border-b max-[760px]:group-data-phc/phc:border-b-pale max-[760px]:group-data-phc/phc:px-3.5 max-[760px]:group-data-phc/phc:py-3 max-[760px]:group-data-phc/phc:after:order-1 max-[760px]:group-data-phc/phc:after:h-0 max-[760px]:group-data-phc/phc:after:[flex-basis:100%] max-[760px]:group-data-phc/phc:last:[border-bottom:0]"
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
                class="sr-only"
                >{{ c.label }}</span
              ><template v-else>{{ c.label }}</template>
            </th>
          </tr>
        </thead>
        <tbody class="max-[760px]:group-data-phc/phc:block">
          <tr
            class="max-[760px]:group-data-phc/phc:flex max-[760px]:group-data-phc/phc:flex-wrap max-[760px]:group-data-phc/phc:items-center max-[760px]:group-data-phc/phc:gap-x-3.5 max-[760px]:group-data-phc/phc:gap-y-1 max-[760px]:group-data-phc/phc:border-b max-[760px]:group-data-phc/phc:border-b-pale max-[760px]:group-data-phc/phc:px-3.5 max-[760px]:group-data-phc/phc:py-3 max-[760px]:group-data-phc/phc:after:order-1 max-[760px]:group-data-phc/phc:after:h-0 max-[760px]:group-data-phc/phc:after:[flex-basis:100%] max-[760px]:group-data-phc/phc:last:[border-bottom:0]"
            v-for="r in rows"
            :key="String(r[rowKey])"
          >
            <td
              class="border-b border-b-pale px-4 py-3 align-middle first:pl-5 last:pr-5 max-[760px]:group-data-phc/phc:block max-[760px]:group-data-phc/phc:border-0 max-[760px]:group-data-phc/phc:p-0! max-[760px]:group-data-phc/phc:text-left max-[760px]:group-data-phc/phc:not-data-nmc:not-data-actcol:order-2 max-[760px]:group-data-phc/phc:not-data-nmc:not-data-actcol:[flex:0_1_auto] max-[760px]:group-data-phc/phc:not-data-nmc:not-data-actcol:text-13 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5 max-[760px]:group-data-phc/phc:data-[l]:flex max-[760px]:group-data-phc/phc:data-[l]:min-w-0 max-[760px]:group-data-phc/phc:data-[l]:items-baseline max-[760px]:group-data-phc/phc:[&:not(:empty)]:data-[l]:before:mr-1.5 max-[760px]:group-data-phc/phc:[&:not(:empty)]:data-[l]:before:text-12 max-[760px]:group-data-phc/phc:[&:not(:empty)]:data-[l]:before:font-semibold max-[760px]:group-data-phc/phc:[&:not(:empty)]:data-[l]:before:text-ink-3 max-[760px]:group-data-phc/phc:[&:not(:empty)]:data-[l]:before:content-[attr(data-l)]"
              v-for="c in columns"
              :key="c.key"
              :class="{
                'r text-right': c.right,
                'tabular-nums': c.right,
                'w-full max-w-0 max-[760px]:group-data-phc/phc:w-auto max-[760px]:group-data-phc/phc:max-w-none max-[760px]:group-data-phc/phc:min-w-0 max-[760px]:group-data-phc/phc:[flex:1_1_0]':
                  c.fill,
                'whitespace-nowrap': fill && !c.fill,
                'max-[760px]:group-data-phc/phc:ml-auto max-[760px]:group-data-phc/phc:flex-none':
                  c.act,
              }"
              :data-l="c.fill || c.act ? undefined : c.label"
              :data-nmc="c.fill || undefined"
              :data-actcol="c.act || undefined"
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
