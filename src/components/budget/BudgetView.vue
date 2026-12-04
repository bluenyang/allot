<script setup lang="ts">
// The screen of 생활 · 저축 · 투자 (spec 022 R-4: the design's 저축 / 투자 boards; 생활 has no board and takes the same
// layout). The head: the name, a line, the month, CSV and the one main button. Number tiles. Then "월급에서 받는 돈" —
// the strip the screen before had (the menu's pay-split value with 총액 수정, the account, the transfer day, the split
// and a notice when the menu has no target yet). Then the tabs (항목 · the menu's second view), and beside them the aside
// of the chosen item — since spec 023 R-5 no side box: a picked row opens its detail in the large dialog (a bottom sheet
// on a phone): its chart (지금 · the months ahead dashed · the goal line), three lines and its 고치기 button. The
// item list: one GoalRow per item (press = choose it, pencil = its editor), the total line with the status, add, and the
// note under it. It only draws: the pages (Living.vue, components/budget/GroupPage.vue) compute every value.
import { computed, ref } from 'vue'
import Button from '../ui/Button.vue'
import EmptyState from '../ui/EmptyState.vue'
import GoalRow from '../ui/GoalRow.vue'
import MiniBars, { type MiniBar } from '../ui/MiniBars.vue'
import MonthPicker, { type MonthBand } from '../ui/MonthPicker.vue'
import PageHead from '../ui/PageHead.vue'
import DetailDialog from '../ui/DetailDialog.vue'
import OpenLink from '../ui/OpenLink.vue'
import StatTile from '../ui/StatTile.vue'
import Tabs from '../ui/Tabs.vue'
import type { Tone } from '../ui/tone'
import type { RouteLocationRaw } from 'vue-router'
import { t } from '../../i18n'
import HelpButton from '../ui/HelpButton.vue'

export interface ViewTile { k: string; tone: Tone; label: string; value: string; sub?: string | { text: string; tip: string }; warn?: string; link?: { label: string; to: RouteLocationRaw } }
export interface ViewCell { label: string; value: string; sub?: string; big?: boolean; action?: { label: string; aria: string } }
export interface ViewRow {
  id: string; name: string; sub?: string; tags?: string[]; amount: string; amountSub?: string; acct?: string
  goal?: { text: string; w: number | null; label: string; warn?: boolean }; end?: string
}
export interface ViewDetail {
  kicker: string; name: string; line: string
  bars: MiniBar[]; chartLabel: string; goal?: { value: number; label: string }
  legend: { solid?: string; projected?: string; goal?: string }
  /** shown in place of the chart when there is none (no balance record) */
  noChart?: string
  rows: { k: string; v: string; strong?: boolean }[]
  editLabel: string
}
export type StatusTone = 'muted' | 'ok' | 'warn' | 'bad'

const props = defineProps<{
  title: string
  desc: string
  addLabel: string
  csvLabel: string
  now: string
  band?: (ym: string) => MonthBand | undefined
  tiles: ViewTile[]
  cells: ViewCell[]
  splitLabel: string
  tabs: { id: string; label: string; count?: number }[]
  listTitle: string
  listHint: string
  sumLine: string
  cols: { name: string; amount: string; acct: string; goal: string; end: string }
  rows: ViewRow[]
  endLabel: string
  total: { amount: string; msg: string; tone: StatusTone }
  note: string
  empty: string
  detail: ViewDetail | null
}>()
const ym = defineModel<string>('ym', { required: true })
const tab = defineModel<string>('tab', { required: true })
const selected = defineModel<string | null>('selected', { required: true })
const emit = defineEmits<{ add: []; edit: [id: string]; action: [index: number]; csv: [] }>()
const listTab = computed(() => props.tabs[0]?.id ?? 'list')
/** the picked row's detail dialog is open (spec 023 R-5) */
const shown = ref(false)
const ink = (tone: StatusTone) => (tone === 'warn' || tone === 'bad' ? 'var(--warn-ink)' : 'var(--ink-3)')
</script>

<template>
  <main class="main bview">
    <PageHead :title="title" :desc="desc" :csv="{ label: csvLabel, testid: 'budget-csv' }" :add="{ label: addLabel, icon: 'plus', testid: 'budget-add' }" @csv="emit('csv')" @add="emit('add')">
      <template #month><MonthPicker v-model="ym" :now="now" :band="band" /></template>
    </PageHead>

    <section class="stats" :aria-label="t('budget.v.tilesLabel')" data-testid="budget-tiles">
      <StatTile v-for="k in tiles" :key="k.k" :data-kpi="k.k" :tone="k.tone" :label="k.label" :value="k.value" :sub="k.sub" :warn="k.warn" :link="k.link" />
    </section>

    <section class="scard" style="padding:0;gap:0;overflow:hidden" :aria-label="t('budget.srcAria')" data-testid="budget-src">
      <div class="sch" style="padding:14px 18px 0"><h2>{{ t('budget.v.srcTitle') }}</h2><OpenLink to="/flow" :name="t('mf.title')" /></div>
      <slot name="notice" />
      <div class="bsrc2">
        <div v-for="(c, i) in cells" :key="i">
          <span class="bl">{{ c.label }}</span>
          <span :class="['bv', 'num', { big: c.big }]">{{ c.value }}
            <Button v-if="c.action" sm kind="ghost" icon="pencil" :aria-label="c.action.aria" data-testid="budget-total" @click="emit('action', i)">{{ c.action.label }}</Button>
          </span>
          <span v-if="c.sub" class="hint">{{ c.sub }}</span>
        </div>
        <div>
          <span class="bl">{{ splitLabel }}</span>
          <slot name="split" />
        </div>
      </div>
    </section>

    <div style="display:flex;flex-direction:column;gap:20px;min-width:0">
        <Tabs v-model="tab" :items="tabs" :label="title" />
        <section v-if="tab === listTab" class="scard" style="padding:0;gap:0" data-testid="budget-list">
          <div class="sch" style="padding:16px 20px 12px"><h2>{{ listTitle }}<HelpButton :text="[listHint, note].filter(Boolean).join('\n')" /></h2><span class="hint num" data-testid="budget-sumline">{{ sumLine }}</span></div>
          <div v-if="rows.length" class="gtable"><div class="gtin">
            <div class="gtr hd" aria-hidden="true"><div class="gtm"><span>{{ cols.name }}</span><span class="gta">{{ cols.amount }}</span><span>{{ cols.acct }}</span><span>{{ cols.goal }}</span><span class="gte">{{ cols.end }}</span></div></div>
            <GoalRow v-for="r in rows" :key="r.id" :data-testid="`item-${r.id}`" :name="r.name" :sub="r.sub" :tags="r.tags" :amount="r.amount" :amount-sub="r.amountSub"
              :acct="r.acct" :goal="r.goal" :end="r.end" :end-label="endLabel" :on="selected === r.id" :edit-label="t('budget.editItem', { name: r.name })"
              @pick="selected = r.id; shown = true" @edit="emit('edit', r.id)" />
          </div></div>
          <div v-else style="padding:0 20px"><EmptyState :title="empty" /></div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;padding:12px 20px;border-top:1px solid var(--line)">
            <b>{{ t('budget.sum') }} <span class="num">{{ total.amount }}</span></b>
            <span class="hint" data-testid="budget-status" :style="{ color: ink(total.tone) }">{{ total.msg }}</span>
            <span style="flex-grow:1" />
            <Button sm icon="plus" @click="emit('add')">{{ addLabel }}</Button>
          </div>
        </section>
        <slot v-else name="tab" />
    </div>

    <DetailDialog v-if="shown && detail" :title="detail.name" :hint="detail.kicker" @close="shown = false">
      <section data-testid="budget-detail" style="display:flex;flex-direction:column;gap:14px">
        <h2 class="sr-only">{{ detail.name }}</h2>
        <span v-if="detail.line" class="hint">{{ detail.line }}</span>
        <MiniBars v-if="detail.bars.length" :bars="detail.bars" :label="detail.chartLabel" width="100%" current="var(--send)" soft="var(--send-bg)"
          :goal="detail.goal" :height="130" :legend="detail.legend" />
        <p v-else class="hint" style="margin:0">{{ detail.noChart }}</p>
        <dl class="kvl"><template v-for="r in detail.rows" :key="r.k"><dt>{{ r.k }}</dt><dd :class="{ strong: r.strong }">{{ r.v }}</dd></template></dl>
      </section>
      <template #actions><Button kind="pri" sm icon="pencil" data-testid="budget-detail-edit" @click="shown = false; emit('edit', selected!)">{{ detail.editLabel }}</Button></template>
    </DetailDialog>
    <!-- the page's dialogs -->
    <slot />
  </main>
</template>
