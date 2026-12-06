<script setup lang="ts">
// 변경 제안 카드 (board .pcard): a change the assistant proposes — its icon tile, name and line, a state pill, and the
// foot with what happens and the action. What it changes (a `.tbl` of before → after rows) goes between them.
// The design's card of 대기 중인 변경 (spec 022 R-4): with `chip`, the head is the source chip (and the `chips` slot)
// with a `meta` line and the state on the right, then the title (15 · 700), the `diff` line (DiffLine), and a line with
// when it applies and its `effect` (in a meaning colour). `pickable` makes that part one button (aria-pressed =
// `picked`, emits `pick`); a picked card has the 2px brand border, a `dim` one (handled) is faded.
import DiffLine from './DiffLine.vue'
import type { IconName } from './icons'
import IconTile from './IconTile.vue'
import Pill from './Pill.vue'
import type { Tone } from './tone'

defineProps<{
  icon?: IconName
  tone?: Tone
  title: string
  sub?: string
  state?: string
  label?: string
  chip?: { label: string; icon?: IconName; tone?: Tone | 'brand' | 'none' }
  meta?: string
  stateTone?: Tone | 'brand' | 'none'
  diff?: { from: string; to: string }
  apply?: string
  effect?: { text: string; color?: string }
  pickable?: boolean
  picked?: boolean
  dim?: boolean
}>()
defineEmits<{ pick: [] }>()
</script>

<template>
  <section
    class="group/pcard flex flex-col gap-2.5 overflow-visible rounded-card border border-line bg-card px-4 py-3.5"
    v-if="chip"
    data-pcard
    :class="{ 'border-2! border-brand! px-3.75! py-3.25!': picked }"
    :data-dim="dim || undefined"
    :aria-label="label ?? title"
  >
    <component
      data-testid="pc2-b"
      :is="pickable ? 'button' : 'div'"
      class="flex min-w-0 flex-col items-stretch gap-1.5 border-0 bg-transparent p-0 text-left text-inherit [[data-dim]>&]:opacity-70"
      :type="pickable ? 'button' : undefined"
      :aria-pressed="pickable ? (picked ? 'true' : 'false') : undefined"
      @click="pickable && $emit('pick')"
    >
      <span
        data-testid="pc2-m"
        class="flex flex-wrap items-center gap-1.5"
      >
        <Pill
          :tone="chip.tone ?? 'brand'"
          :icon="chip.icon"
          >{{ chip.label }}</Pill
        ><slot name="chips" />
        <span
          v-if="meta"
          class="text-12 text-ink-3"
          >{{ meta }}</span
        >
        <span
          v-if="state"
          class="ml-auto"
          ><Pill :tone="stateTone ?? 'none'">{{ state }}</Pill></span
        >
      </span>
      <b
        data-testid="pc2-t"
        class="text-15 font-bold wrap-anywhere"
        >{{ title }}</b
      >
      <span
        v-if="sub"
        class="text-12 text-ink-3"
        >{{ sub }}</span
      >
      <DiffLine
        v-if="diff"
        :from="diff.from"
        :to="diff.to"
      />
      <span
        data-testid="pc2-l"
        data-pc2l
        v-if="apply || effect"
        class="group/pc2l flex flex-wrap gap-x-3.5 gap-y-1 text-13"
        ><span
          v-if="apply"
          class="text-13 text-ink-3"
          >{{ apply }}</span
        ><b
          :class="effect.color"
          v-if="effect"
          class="font-semibold whitespace-nowrap tabular-nums"
          >{{ effect.text }}</b
        ></span
      >
    </component>
    <slot />
    <div
      v-if="$slots.foot"
      data-pc2-f
      class="group/pc2-f flex flex-wrap items-center justify-end gap-2 border-t border-t-line pt-2.5"
    >
      <slot name="foot" />
    </div>
  </section>
  <section
    v-else
    data-pcard
    class="group/pcard overflow-hidden rounded-[10px] border border-line bg-card"
    :aria-label="label ?? title"
  >
    <div class="flex flex-wrap items-center gap-2.5 border-b border-b-pale px-3.5 py-3">
      <IconTile
        v-if="icon"
        :icon="icon"
        :tone="tone ?? 'bal'"
        size="sm"
      /><span class="flex min-w-0 [flex:1_1_180px] flex-col"
        ><b>{{ title }}</b
        ><small
          v-if="sub"
          class="text-12 text-ink-3"
          >{{ sub }}</small
        ></span
      ><span
        v-if="state"
        class="inline-flex items-center gap-1 rounded-full bg-pale px-2.25 py-0.75 text-12 font-semibold whitespace-nowrap text-ink-2"
        >{{ state }}</span
      >
    </div>
    <slot />
    <div
      v-if="$slots.foot"
      class="flex flex-wrap items-center gap-x-2.5 gap-y-2 bg-hover px-3.5 py-2.5"
    >
      <slot name="foot" />
    </div>
  </section>
</template>
