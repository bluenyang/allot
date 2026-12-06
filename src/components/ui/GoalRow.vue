<script setup lang="ts">
import { t } from '../../i18n'
import { vEll } from '../../lib/ell'
import Pill from './Pill.vue'
// 목표 줄 (spec 022, the design's 저축 · 투자 항목 표): one item of a budget menu as a selectable row — the name with its
// line and small tags, the amount (in 보냄's colour) with its line, the account, the goal with a progress bar and its
// label, the value at the month's end, and the pencil. The row's main part is one button (`on` = chosen: the brand's
// pale ground, aria-pressed); the pencil is its own button beside it. Put rows in `.gtable` (`.gtin` inside) after a
// head row `<div class="gtr hd"><div class="gtm">…5 spans…</div></div>`. On a phone the row is a card: the name and
// the amount on top, the account under the name, the goal under them and the month-end value beside the goal.
import RowActions from './RowActions.vue'

defineProps<{
  name: string
  sub?: string
  tags?: readonly string[]
  amount: string
  amountSub?: string
  acct?: string
  /** the goal column: its text, a bar of `w` percent (null = no bar), the line under it; `warn` colours bar and line */
  goal?: { text: string; w: number | null; label: string; warn?: boolean }
  end?: string
  /** the month-end value's name on a phone ("12월 말") */
  endLabel?: string
  on?: boolean
  editLabel: string
}>()
defineEmits<{ pick: []; edit: [] }>()
</script>

<template>
  <div
    class="grid grid-cols-[minmax(0,_1fr)_48px] items-center border-t border-t-line max-[760px]:mx-0 max-[760px]:mt-0 max-[760px]:mb-2.5 max-[760px]:items-start max-[760px]:rounded-card max-[760px]:border max-[760px]:border-line max-[760px]:bg-card"
    :class="[{ 'on bg-sel max-[760px]:border-2! max-[760px]:border-brand!': on }]"
  >
    <button
      data-testid="gtm"
      type="button"
      class="focus-visible:outline-offset--2 grid w-full cursor-pointer grid-cols-[minmax(0,_1.4fr)_140px_minmax(0,_1fr)_minmax(0,_1.3fr)_130px] items-center gap-3 border-0 bg-transparent pt-3 pr-0 pb-3 pl-5 text-left text-14 text-ink [font:inherit] focus-visible:[outline:2px_solid_var(--ink)] max-[760px]:grid-cols-[minmax(0,_1fr)_auto] max-[760px]:gap-2.5 max-[760px]:pt-3 max-[760px]:pr-0 max-[760px]:pb-3 max-[760px]:pl-3.5 max-[760px]:[grid-template-areas:'n_a'_'g_g'_'e_e']"
      :aria-pressed="on ? 'true' : 'false'"
      @click="$emit('pick')"
    >
      <span class="flex min-w-0 flex-col gap-0.5 max-[760px]:[grid-area:n]">
        <b
          class="block max-w-full min-w-0 overflow-hidden font-semibold text-ellipsis whitespace-nowrap"
          v-ell
          >{{ name }}</b
        >
        <small
          class="block max-w-full min-w-0 overflow-hidden text-12 text-ellipsis whitespace-nowrap text-ink-3"
          v-if="sub"
          v-ell
          >{{ sub }}</small
        >
        <span
          v-if="tags?.length"
          class="mt-0.5 flex flex-wrap gap-1"
          ><Pill
            v-for="x in tags"
            :key="x"
            tone="none"
            >{{ x }}</Pill
          ></span
        >
        <small
          v-if="acct"
          class="hidden text-12 text-ink-3 max-[760px]:block"
          >{{ acct }}</small
        >
      </span>
      <span class="flex flex-col items-end gap-0.5 whitespace-nowrap max-[760px]:[grid-area:a]"
        ><b class="font-semibold text-send-ink tabular-nums">{{ amount }}</b
        ><small
          v-if="amountSub"
          class="text-12 text-ink-3 tabular-nums"
          >{{ amountSub }}</small
        ></span
      >
      <span class="min-w-0 max-[760px]:hidden"
        ><span
          class="block max-w-full min-w-0 overflow-hidden text-ellipsis whitespace-nowrap"
          v-ell
          >{{ acct }}</span
        ></span
      >
      <span class="flex min-w-0 flex-col gap-1.25 text-13 max-[760px]:[grid-area:g]">
        <template v-if="goal">
          <span
            class="block max-w-full min-w-0 overflow-hidden text-ellipsis whitespace-nowrap"
            v-ell
            >{{ goal.text }}</span
          >
          <span
            v-if="goal.w !== null"
            class="block h-1.5 overflow-hidden rounded-[3px] bg-soft"
            ><i
              class="block h-full rounded-[3px]"
              :style="{
                width: `${Math.max(0, Math.min(100, goal.w))}%`,
                background: goal.warn ? 'var(--warn)' : 'var(--send)',
              }"
          /></span>
          <small
            class="block max-w-full min-w-0 overflow-hidden text-12 text-ellipsis whitespace-nowrap text-ink-3"
            v-ell
            :style="goal.warn ? { color: 'var(--warn-ink)' } : undefined"
            >{{ goal.label }}</small
          >
        </template>
      </span>
      <span
        class="text-right font-semibold whitespace-nowrap tabular-nums max-[760px]:flex max-[760px]:justify-between max-[760px]:gap-2 max-[760px]:text-12 max-[760px]:[grid-area:e]"
        ><small
          v-if="endLabel"
          class="hidden max-[760px]:block max-[760px]:font-medium max-[760px]:text-ink-3"
          >{{ endLabel }}</small
        >{{ end }}</span
      >
    </button>
    <RowActions
      class="max-[760px]:mt-2!"
      :items="[
        { icon: 'pencil', label: editLabel, tip: t('kit.edit'), onClick: () => $emit('edit') },
      ]"
    />
  </div>
</template>
