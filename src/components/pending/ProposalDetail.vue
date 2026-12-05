<script setup lang="ts">
// What a proposal changes (spec 022 R-4, the design's "무엇이 바뀌나"; master's card detail, spec 010 S-6): its one
// before → after when it has one, every row it changes (추가 · 수정 · 삭제, the field list before and after), the transfer
// and every distribution target of this and next month before and after, and what it does to 여유. In the aside on a
// desktop, inside the picked card on a phone.
import { computed } from 'vue'

import { t } from '../../i18n'
import {
  changed,
  fieldName,
  money,
  monthLabel,
  rowFields,
  rowTarget,
  worded,
  type MonthPreview,
  type Proposal,
  type RowChange,
} from '../../lib/proposals'
import ChangeTable from '../ui/ChangeTable.vue'
import DiffLine from '../ui/DiffLine.vue'
import KvList from '../ui/KvList.vue'
import Pill from '../ui/Pill.vue'
import { deltaInk, net, pairOf, signed } from './proposal-words'

const props = defineProps<{ p: Proposal }>()

const pair = computed(() => pairOf(props.p.preview.rows))
const head = computed(
  () => [t('history.colField'), t('history.colBefore'), t('history.colAfter')] as const,
)
const opTone = (c: RowChange) => (c.op === 'insert' ? 'in' : c.op === 'delete' ? 'warn' : 'none')
const rowsOf = (c: RowChange) =>
  rowFields(c).map((f) => ({
    k: f.k,
    label: fieldName(f.k, c.table),
    b: c.op === 'insert' ? '—' : worded(f.k, f.b, c.before, c.table),
    a: c.op === 'delete' ? '—' : worded(f.k, f.a, c.after, c.table),
    sig: f.k === 'verified' && !(c.after ?? c.before)?.verified,
  }))
const line = (k: string, d: { before: number | null; after: number | null }, testid: string) =>
  changed(d)
    ? { k, v: `${money(d.before)} → ${money(d.after)}`, strong: true, testid }
    : { k, v: money(d.before), color: 'var(--ink-3)', testid }
const monthItems = (mo: MonthPreview) => [
  line(t('pending.transfer'), mo.transferKrw, 'm-transfer'),
  ...mo.distribution.map((r) => line(r.name, r.amountKrw, `m-${r.targetId}`)),
]
const effects = computed(() =>
  props.p.preview.months
    .map((mo) => {
      const d = mo.remainderKrw.after - mo.remainderKrw.before
      return {
        month: mo.month,
        text: d ? t('pending.effLeft', { month: monthLabel(mo.month), amount: signed(d) }) : '',
        color: deltaInk(d),
      }
    })
    .filter((x) => x.text),
)
</script>

<template>
  <div
    class="pdet flex flex-col gap-3"
    :data-detail="p.id"
  >
    <DiffLine
      v-if="pair.diff"
      box
      :from="pair.diff.from"
      :to="pair.diff.to"
    />
    <h3 class="m-0 text-13 font-bold text-ink-3">{{ t('pending.asideRows') }}</h3>
    <div
      v-for="(c, i) in p.preview.rows"
      :key="i"
      class="flex flex-col gap-1.5"
      data-row
    >
      <span class="pdrh flex flex-wrap items-center gap-1.5 text-13"
        ><Pill :tone="opTone(c)">{{ t(`history.op.${c.op}`) }}</Pill
        ><b class="wrap-anywhere">{{ rowTarget(c) }}</b></span
      >
      <ChangeTable
        :head="head"
        :rows="rowsOf(c)"
        :label="rowTarget(c)"
      />
    </div>
    <template v-if="p.preview.months.length">
      <h3 class="m-0 text-13 font-bold text-ink-3">{{ t('pending.monthsTitle') }}</h3>
      <section
        v-for="mo in p.preview.months"
        :key="mo.month"
        class="flex flex-col gap-1.5"
        :data-month="mo.month"
      >
        <span class="flex flex-wrap justify-between gap-2 text-13"
          ><b class="tabular-nums">{{ monthLabel(mo.month) }}</b
          ><b
            v-if="net(mo)"
            class="tabular-nums"
            data-net
            :style="{ color: net(mo)!.color }"
            >{{ net(mo)!.text }}</b
          ></span
        >
        <KvList :items="monthItems(mo)" />
      </section>
    </template>
    <div
      class="peff flex flex-wrap justify-between gap-x-2.5 gap-y-1.5 rounded-[10px] bg-soft px-3.5 py-3 text-14"
    >
      <span class="text-ink-3">{{ t('pending.asideEff') }}</span>
      <span
        class="text-ink-3"
        v-if="effects.length"
        style="display: flex; flex-direction: column; align-items: flex-end; gap: 2px"
        ><b
          v-for="e in effects"
          :key="e.month"
          class="whitespace-nowrap tabular-nums"
          :style="{ color: e.color }"
          >{{ e.text }}</b
        ></span
      >
      <b
        class="whitespace-nowrap"
        v-else
        style="color: var(--ink-3)"
        >{{ t('pending.effNone') }}</b
      >
    </div>
  </div>
</template>
