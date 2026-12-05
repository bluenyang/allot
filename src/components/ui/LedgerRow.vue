<script setup lang="ts">
import { vEll } from '../../lib/ell'
// 원장 줄 (spec 022 R-4): one dated line of a list — a short lead (a day, a date block), the name with a muted line under
// it, an optional chip, the amount in its meaning colour at the right, then optional trailing buttons (slot). `pick` makes
// the line a button; `block` draws the lead as a month/day block (다가오는 일정).
import Icon from './Icon.vue'
import type { IconName } from './icons'
import { mark, type Tone } from './tone'

defineProps<{
  lead?: string
  block?: { m: string; d: string }
  name: string
  sub?: string
  chip?: { text: string; icon?: IconName; tone?: Tone | 'none'; dashed?: boolean }
  amount?: string
  tone?: Tone | 'ink'
  pick?: boolean
  label?: string
}>()
defineEmits<{ pick: [] }>()
</script>

<template>
  <component
    :is="pick ? 'button' : 'div'"
    :type="pick ? 'button' : undefined"
    :class="['lgr', { pick, blk: !!block }]"
    :aria-label="pick ? label : undefined"
    @click="pick && $emit('pick')"
  >
    <span
      v-if="block"
      class="lgb"
      aria-hidden="true"
      ><small>{{ block.m }}</small><b class="num">{{ block.d }}</b></span
    >
    <span
      v-else-if="lead !== undefined"
      class="lgl num"
      >{{ lead }}</span
    >
    <span class="lgn"
      ><b v-ell>{{ name }}</b
      ><small
        v-if="sub"
        v-ell
        >{{ sub }}</small
      ></span
    >
    <span
      v-if="chip"
      :class="['lgc', { dashed: chip.dashed }]"
      :style="chip.tone && chip.tone !== 'none' ? { color: mark(chip.tone) } : undefined"
      ><Icon
        v-if="chip.icon"
        :name="chip.icon"
        :size="13"
      />{{ chip.text }}</span
    >
    <span
      v-if="amount"
      class="lga num"
      :style="{ color: !tone || tone === 'ink' ? 'var(--ink)' : mark(tone) }"
      >{{ amount }}</span
    >
    <slot />
  </component>
</template>
