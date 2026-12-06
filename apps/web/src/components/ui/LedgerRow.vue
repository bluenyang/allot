<script setup lang="ts">
import { vEll } from '../../lib/ell'
// 원장 줄 (spec 022 R-4): one dated line of a list — a short lead (a day, a date block), the name with a muted line under
// it, an optional chip, the amount in its meaning colour at the right, then optional trailing buttons (slot). `pick` makes
// the line a button; `block` draws the lead as a month/day block (다가오는 일정).
import Icon from './Icon.vue'
import type { IconName } from './icons'
import { mark, markText, type Tone } from './tone'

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
    class="group/lgr flex w-full items-center gap-3 border-0 border-t border-t-line bg-transparent px-0 py-2.25 text-left text-ink [font:inherit] group-data-evday/evday:px-0 group-data-evday/evday:py-2.5 first-of-type:border-t! first-of-type:border-t-line! [[data-evrow]>&]:min-w-0 [[data-evrow]>&]:flex-1 [[data-evrow]>&]:[border-top:0]"
    :is="pick ? 'button' : 'div'"
    :type="pick ? 'button' : undefined"
    :class="{ 'cursor-pointer': pick }"
    :data-pick="pick || undefined"
    :aria-label="pick ? label : undefined"
    @click="pick && $emit('pick')"
  >
    <span
      v-if="block"
      class="flex h-11 w-12 flex-none flex-col items-center justify-center rounded-[8px] bg-soft"
      aria-hidden="true"
      ><small class="text-11 leading-[1.2] text-ink-3">{{ block.m }}</small
      ><b class="text-16 leading-[1.2] font-bold tabular-nums">{{ block.d }}</b></span
    >
    <span
      v-else-if="lead !== undefined"
      class="min-w-9 flex-none text-13 text-ink-3 tabular-nums"
      >{{ lead }}</span
    >
    <span class="flex min-w-0 flex-1 flex-col gap-0.5"
      ><b
        class="block max-w-full min-w-0 overflow-hidden text-14 font-semibold text-ellipsis whitespace-nowrap group-data-pick/lgr:group-hover/lgr:text-brand"
        v-ell
        >{{ name }}</b
      ><small
        class="block max-w-full min-w-0 overflow-hidden text-12 text-ellipsis whitespace-nowrap text-ink-3"
        v-if="sub"
        v-ell
        >{{ sub }}</small
      ></span
    >
    <span
      class="inline-flex items-center gap-1 text-12 whitespace-nowrap text-ink-3"
      v-if="chip"
      :class="[
        { 'rounded-full border border-dashed border-line-2 px-2 py-0.25': chip.dashed },
        chip.tone && chip.tone !== 'none' ? markText(chip.tone) : undefined,
      ]"
      ><Icon
        v-if="chip.icon"
        :name="chip.icon"
        :size="13"
      />{{ chip.text }}</span
    >
    <span
      :class="!tone || tone === 'ink' ? 'text-ink' : markText(tone)"
      v-if="amount"
      class="text-right text-14 font-semibold whitespace-nowrap tabular-nums"
      >{{ amount }}</span
    >
    <slot />
  </component>
</template>
