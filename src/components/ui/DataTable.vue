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
    class="card"
    style="overflow: hidden"
  >
    <div class="tw">
      <table :class="['tbl', { phc: cards }]">
        <thead>
          <tr>
            <th
              v-for="c in columns"
              :key="c.key"
              scope="col"
              :class="{ r: c.right, nw: fill && !c.fill }"
            >
              <span
                v-if="c.act"
                class="vh"
                >{{ c.label }}</span
              ><template v-else>{{ c.label }}</template>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="r in rows"
            :key="String(r[rowKey])"
          >
            <td
              v-for="c in columns"
              :key="c.key"
              :class="{ r: c.right, num: c.right, nmc: c.fill, nw: fill && !c.fill, act: c.act }"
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
