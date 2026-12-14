<script setup lang="ts">
// One card of the flow ribbons (see FlowRibbons.vue for what each field of a node means). A card with rows or a kind
// shows its own icon (the one picked for the account; an income's, a spending's) at the top right, its type (통장 ·
// 지출) as the icon's tooltip (user, 2026-12-08). A picked card of rows is named by its name and described by its rows and
// its date line, the words on screen (design review 2026-12-09: its label had kept the one amount of before).
import { useId } from 'vue'

import { vTip } from '../../lib/tooltip'
import { amountPx, edge, ground, type FlowNode } from './flow-ribbons'
import Icon from './Icon.vue'
import IconTile from './IconTile.vue'
import { TAG_CLASS } from './tag-color'

defineProps<{ n: FlowNode; pick?: boolean; selected?: string | null }>()
const emit = defineEmits<{ pick: [] }>()
const dId = useId()
</script>

<template>
  <component
    :is="pick ? 'button' : 'div'"
    class="absolute flex cursor-pointer items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-left text-14 leading-[1.3] text-ink hover:border-brand!"
    :class="[
      edge(n, pick, selected),
      ground(n),
      {
        'cursor-default!': !pick,
        'focus-visible:[outline:2px_solid_var(--brand)] focus-visible:outline-offset-[-2px]': pick,
        'items-start! rounded-[12px]!': n.kind !== undefined,
        // the tag colour's edge is clipped by the card, so it follows the border's inner curve whatever its width
        'overflow-hidden': !!n.color,
      },
    ]"
    :type="pick ? 'button' : undefined"
    :data-node="n.key"
    :aria-pressed="pick ? (selected === n.key ? 'true' : 'false') : undefined"
    :aria-label="pick ? (n.rows ? n.name : (n.aria ?? `${n.name} ${n.amount}`)) : undefined"
    :aria-describedby="
      pick && n.rows
        ? [n.warn ? `${dId}-s` : '', `${dId}-r`, n.when ? `${dId}-w` : ''].filter(Boolean).join(' ')
        : undefined
    "
    :style="{
      left: `${n.x}px`,
      top: `${n.y}px`,
      width: `${n.w}px`,
      height: `${n.h}px`,
    }"
    @click="pick && emit('pick')"
  >
    <!-- spec 027 R-3: the tag colour's top edge (the picked, dashed or warning border stays as it is); the card clips
         it, so a thicker border (picked) keeps it inside -->
    <span
      v-if="n.color"
      class="pointer-events-none absolute inset-x-0 top-0 h-0.75"
      :class="TAG_CLASS[n.color].edge"
      data-tag-edge
      aria-hidden="true"
    />
    <IconTile
      v-if="!n.big && n.icon && n.kind === undefined"
      :icon="n.icon"
      :tone="n.tone"
      size="sm"
    />
    <span
      v-if="n.kind !== undefined"
      class="flex min-w-0 flex-1 flex-col gap-0.75 self-stretch"
    >
      <!-- a card in the warning look (not an account card: those say 주의 and 경고 in their rows) names it for a screen reader -->
      <span
        v-if="n.warn"
        :id="`${dId}-s`"
        class="sr-only"
        >{{ n.warn }}</span
      >
      <span class="flex min-w-0 items-start gap-1.5"
        ><span
          v-tip="n.name"
          class="min-w-0 [flex:1_1_auto] overflow-hidden text-14 font-bold tracking-[-0.01em] text-ellipsis whitespace-nowrap text-ink"
          >{{ n.name }}</span
        ><span
          v-if="n.icon"
          v-tip="n.type ?? null"
          class="ml-auto grid size-6 flex-none place-items-center rounded-[7px]"
          :class="n.color ? TAG_CLASS[n.color].tile : 'bg-neutral-soft text-neutral-ink'"
          :aria-label="n.type"
          data-node-icon
          ><Icon
            :name="n.icon"
            :size="14" /></span
        ><small
          v-else-if="n.type"
          class="ml-auto flex-none text-11 leading-4.5 font-semibold text-ink-3"
          >{{ n.type }}</small
        ></span
      >
      <!-- the rows from the top: a card shorter than the map's tallest keeps its rows together -->
      <span
        v-if="n.rows"
        :id="`${dId}-r`"
        class="mt-0.5 flex flex-col gap-0.25"
        :class="{ 'flex-1': !n.when }"
        ><span
          class="group/frow flex min-w-0 items-center justify-between gap-1.5"
          :class="{ 'mt-1 border-t border-line pt-1.5': r.split }"
          v-for="r in n.rows"
          :key="r.label"
          :data-st="r.strong || undefined"
          :data-row="r.label"
          ><span class="flex min-w-0 items-center gap-1.5"
            ><i
              v-if="r.dot"
              class="size-1.5 flex-none rounded-full"
              :class="r.dot"
              aria-hidden="true"
            /><small
              class="text-11 font-semibold whitespace-nowrap text-ink-3 group-data-st/frow:text-13 group-data-st/frow:font-bold group-data-st/frow:text-ink"
              >{{ r.label }}</small
            ><small
              v-if="r.badge"
              data-badge
              class="inline-flex h-4.5 flex-none items-center rounded-[9px] px-1.5 text-11 font-bold whitespace-nowrap"
              :class="
                r.badge.tone === 'danger'
                  ? 'bg-danger-soft text-danger'
                  : 'bg-warn-soft text-warn-ink'
              "
              >{{ r.badge.text }}</small
            ></span
          ><b
            :class="r.color ? r.color : undefined"
            class="text-13 font-bold whitespace-nowrap tabular-nums group-data-st/frow:text-15 group-data-st/frow:font-extrabold"
            >{{ r.value }}</b
          ></span
        ></span
      >
      <span
        v-else
        class="flex min-w-0 items-center! items-start gap-1.5"
        ><b
          class="text-20 leading-[1.2] font-extrabold tracking-[-0.02em] whitespace-nowrap tabular-nums"
          :class="n.bad || n.warn ? 'text-warn-ink' : (n.amountColor ?? 'text-ink')"
          :style="{ fontSize: `${amountPx(n)}px` }"
          >{{ n.amount }}</b
        ><small
          v-if="n.tag"
          class="mt-0.25 flex-none rounded-[8px] border border-dashed border-line-2 px-1.5 py-0 text-11 leading-4 font-semibold text-ink-3"
          >{{ n.tag }}</small
        ></span
      >
      <small
        v-if="!n.rows && n.sub"
        class="overflow-hidden text-12 font-semibold text-ellipsis whitespace-nowrap text-ink-3"
        >{{ n.sub }}</small
      >
      <!-- a card of rows with a date (an income, a spending): the date as before, at the right; an income's state after it -->
      <span
        v-if="n.rows && n.when"
        :id="`${dId}-w`"
        class="mt-auto flex min-w-0 items-center justify-end gap-1.5"
        ><small
          v-if="n.tag"
          class="flex-none rounded-[8px] border border-dashed border-line-2 px-1.5 py-0 text-11 leading-4 font-semibold text-ink-3"
          >{{ n.tag }}</small
        ><small
          class="overflow-hidden text-12 font-semibold text-ellipsis whitespace-nowrap text-ink-3"
          >{{ n.when }}</small
        ></span
      >
    </span>
    <span
      v-else
      class="flex min-w-0 flex-1 flex-col gap-0.75"
    >
      <span
        v-tip="pick ? n.name : null"
        class="overflow-hidden text-14 font-semibold tracking-[-0.01em] text-ellipsis whitespace-nowrap text-ink-2"
        :class="{
          '[display:-webkit-box] leading-[1.25] wrap-anywhere break-keep whitespace-normal! [-webkit-box-orient:vertical] [-webkit-line-clamp:2] [line-clamp:2]':
            pick,
        }"
        >{{ n.name }}</span
      >
      <small
        v-if="n.sub"
        class="overflow-hidden text-12 font-semibold text-ellipsis whitespace-nowrap text-ink-3"
        >{{ n.sub }}</small
      >
      <b
        class="text-20 leading-[1.2] font-extrabold tracking-[-0.02em] whitespace-nowrap tabular-nums"
        :class="n.bad ? 'text-warn-ink' : 'text-ink'"
        :style="{ fontSize: `${amountPx(n)}px` }"
        >{{ n.amount }}</b
      >
    </span>
  </component>
</template>
