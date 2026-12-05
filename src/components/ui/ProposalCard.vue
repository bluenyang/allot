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
    v-if="chip"
    :class="['pcard', 'pc2', { on: picked, dim }]"
    :aria-label="label ?? title"
  >
    <component
      :is="pickable ? 'button' : 'div'"
      class="pc2-b"
      :type="pickable ? 'button' : undefined"
      :aria-pressed="pickable ? (picked ? 'true' : 'false') : undefined"
      @click="pickable && $emit('pick')"
    >
      <span class="pc2-m">
        <Pill
          :tone="chip.tone ?? 'brand'"
          :icon="chip.icon"
          >{{ chip.label }}</Pill
        ><slot name="chips" />
        <span
          v-if="meta"
          class="hint"
          >{{ meta }}</span
        >
        <span
          v-if="state"
          class="pc2-s"
          ><Pill :tone="stateTone ?? 'none'">{{ state }}</Pill></span
        >
      </span>
      <b class="pc2-t">{{ title }}</b>
      <span
        v-if="sub"
        class="hint"
        >{{ sub }}</span
      >
      <DiffLine
        v-if="diff"
        :from="diff.from"
        :to="diff.to"
      />
      <span
        v-if="apply || effect"
        class="pc2-l"
        ><span
          v-if="apply"
          class="hint"
          >{{ apply }}</span
        ><b
          v-if="effect"
          class="num"
          :style="{ color: effect.color }"
          >{{ effect.text }}</b
        ></span
      >
    </component>
    <slot />
    <div
      v-if="$slots.foot"
      class="pc2-f"
    >
      <slot name="foot" />
    </div>
  </section>
  <section
    v-else
    class="pcard"
    :aria-label="label ?? title"
  >
    <div class="pc-h">
      <IconTile
        v-if="icon"
        :icon="icon"
        :tone="tone ?? 'bal'"
        size="sm"
      /><span style="flex: 1 1 180px; min-width: 0; display: flex; flex-direction: column"
        ><b>{{ title }}</b
        ><small
          v-if="sub"
          class="hint"
          >{{ sub }}</small
        ></span
      ><span
        v-if="state"
        class="pill"
        style="background: var(--pale); color: var(--ink-2)"
        >{{ state }}</span
      >
    </div>
    <slot />
    <div
      v-if="$slots.foot"
      class="pc-f"
    >
      <slot name="foot" />
    </div>
  </section>
</template>
