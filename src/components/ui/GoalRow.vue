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
  <div :class="['gtr', { on }]">
    <button
      type="button"
      class="gtm"
      :aria-pressed="on ? 'true' : 'false'"
      @click="$emit('pick')"
    >
      <span class="gtn">
        <b v-ell>{{ name }}</b>
        <small
          v-if="sub"
          v-ell
          >{{ sub }}</small
        >
        <span
          v-if="tags?.length"
          class="gtt"
          ><Pill
            v-for="x in tags"
            :key="x"
            tone="none"
            >{{ x }}</Pill
          ></span
        >
        <small
          v-if="acct"
          class="gtph"
          >{{ acct }}</small
        >
      </span>
      <span class="gta"
        ><b class="num">{{ amount }}</b
        ><small
          v-if="amountSub"
          class="num"
          >{{ amountSub }}</small
        ></span
      >
      <span class="gtc"><span v-ell>{{ acct }}</span></span>
      <span class="gtg">
        <template v-if="goal">
          <span v-ell>{{ goal.text }}</span>
          <span
            v-if="goal.w !== null"
            class="gtbar"
            ><i
              :style="{
                width: `${Math.max(0, Math.min(100, goal.w))}%`,
                background: goal.warn ? 'var(--warn)' : 'var(--send)',
              }"
          /></span>
          <small
            v-ell
            :style="goal.warn ? { color: 'var(--warn-ink)' } : undefined"
            >{{ goal.label }}</small
          >
        </template>
      </span>
      <span class="gte num"
        ><small
          v-if="endLabel"
          class="gtel"
          >{{ endLabel }}</small
        >{{ end }}</span
      >
    </button>
    <RowActions
      :items="[
        { icon: 'pencil', label: editLabel, tip: t('kit.edit'), onClick: () => $emit('edit') },
      ]"
    />
  </div>
</template>
