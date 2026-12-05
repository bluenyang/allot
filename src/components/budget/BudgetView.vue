<script setup lang="ts">
// The screen of 생활 · 저축 · 투자 (spec 022 R-4: the design's 저축 / 투자 boards; 생활 has no board and takes the same
// layout). The head: the name, a line, the month, CSV and the one main button. Number tiles. Then "월급에서 받는 돈" —
// the strip the screen before had (the menu's pay-split value with 총액 수정, the account, the transfer day, the split
// and a notice when the menu has no target yet). Then the tabs (항목 · the menu's second view), and beside them the aside
// of the chosen item: its chart (지금 · the months ahead dashed · the goal line), three lines and its 고치기 button. The
// item list: one GoalRow per item (press = choose it, pencil = its editor), the total line with the status, add, and the
// note under it. It only draws: the pages (Living.vue, components/budget/GroupPage.vue) compute every value.
import { computed } from 'vue'
import type { RouteLocationRaw } from 'vue-router'

import { t } from '../../i18n'
import type { Trend } from '../../lib/trend'
import Button from '../ui/Button.vue'
import EmptyState from '../ui/EmptyState.vue'
import GoalRow from '../ui/GoalRow.vue'
import HelpButton from '../ui/HelpButton.vue'
import MiniBars, { type MiniBar } from '../ui/MiniBars.vue'
import MonthPicker, { type MonthBand } from '../ui/MonthPicker.vue'
import OpenLink from '../ui/OpenLink.vue'
import PageHead from '../ui/PageHead.vue'
import StatTile from '../ui/StatTile.vue'
import Tabs from '../ui/Tabs.vue'
import type { Tone } from '../ui/tone'

export interface ViewTile {
  k: string
  tone: Tone
  label: string
  value: string
  sub?: string | { text: string; tip: string }
  warn?: string
  link?: { label: string; to: RouteLocationRaw }
  trend?: Trend
}
export interface ViewCell {
  label: string
  value: string
  sub?: string
  big?: boolean
  action?: { label: string; aria: string }
}
export interface ViewRow {
  id: string
  name: string
  sub?: string
  tags?: string[]
  amount: string
  amountSub?: string
  acct?: string
  goal?: { text: string; w: number | null; label: string; warn?: boolean }
  end?: string
}
export interface ViewDetail {
  kicker: string
  name: string
  line: string
  bars: MiniBar[]
  chartLabel: string
  goal?: { value: number; label: string }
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
const ink = (tone: StatusTone) =>
  tone === 'warn' || tone === 'bad' ? 'var(--warn-ink)' : 'var(--ink-3)'
</script>

<template>
  <main
    class="bview mx-auto my-0 flex w-full max-w-420 grow flex-col gap-4 px-6 pt-5 pb-10 max-[760px]:gap-3.5! max-[760px]:p-4!"
  >
    <PageHead
      :title="title"
      :desc="desc"
      :csv="{ label: csvLabel, testid: 'budget-csv' }"
      :add="{ label: addLabel, icon: 'plus', testid: 'budget-add' }"
      @csv="emit('csv')"
      @add="emit('add')"
    >
      <template #month
        ><MonthPicker
          v-model="ym"
          :now="now"
          :band="band"
      /></template>
    </PageHead>

    <section
      class="grid grid-cols-[repeat(auto-fit,_minmax(170px,_1fr))] gap-3 max-[760px]:grid-cols-[repeat(2,_minmax(0,_1fr))] max-[760px]:gap-2.5"
      :aria-label="t('budget.v.tilesLabel')"
      data-testid="budget-tiles"
    >
      <StatTile
        v-for="k in tiles"
        :key="k.k"
        :data-kpi="k.k"
        :tone="k.tone"
        :label="k.label"
        :value="k.value"
        :sub="k.sub"
        :warn="k.warn"
        :link="k.link"
        :trend="k.trend"
      />
    </section>

    <section
      class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
      style="padding: 0; gap: 0; overflow: hidden"
      :aria-label="t('budget.srcAria')"
      data-testid="budget-src"
    >
      <div
        class="sch flex flex-wrap items-baseline justify-between gap-2"
        style="padding: 14px 18px 0"
      >
        <h2 class="m-0 text-15 font-bold">{{ t('budget.v.srcTitle') }}</h2>
        <OpenLink
          to="/flow"
          :name="t('mf.title')"
        />
      </div>
      <slot name="notice" />
      <div class="bsrc2 grid grid-cols-[repeat(auto-fit,_minmax(180px,_1fr))] p-0">
        <div
          class="flex min-w-0 flex-col gap-1 border-l border-l-line px-4.5 py-3.5 first:[border-left:0] max-[760px]:border-t max-[760px]:border-t-line max-[760px]:[border-left:0] max-[760px]:first:[border-top:0]"
          v-for="(c, i) in cells"
          :key="i"
        >
          <span class="text-12 font-semibold text-ink-3">{{ c.label }}</span>
          <span
            class="flex flex-wrap items-center gap-1.5 text-15 font-bold wrap-anywhere tabular-nums"
            :class="[{ 'big text-19!': c.big }]"
            >{{ c.value }}
            <Button
              v-if="c.action"
              sm
              kind="ghost"
              icon="pencil"
              :aria-label="c.action.aria"
              data-testid="budget-total"
              @click="emit('action', i)"
              >{{ c.action.label }}</Button
            >
          </span>
          <span
            v-if="c.sub"
            class="text-12 text-ink-3"
            >{{ c.sub }}</span
          >
        </div>
        <div
          class="flex min-w-0 flex-col gap-1 border-l border-l-line px-4.5 py-3.5 first:[border-left:0] max-[760px]:border-t max-[760px]:border-t-line max-[760px]:[border-left:0] max-[760px]:first:[border-top:0]"
        >
          <span class="text-12 font-semibold text-ink-3">{{ splitLabel }}</span>
          <slot name="split" />
        </div>
      </div>
    </section>

    <div
      class="flex flex-wrap items-start gap-5 max-[760px]:gap-4 [&:has(>_.fpanel)]:grid [&:has(>_.fpanel)]:grid-cols-[minmax(0,_1fr)_minmax(340px,_32%)] max-[1180px]:[&:has(>_.fpanel)]:grid-cols-[minmax(0,_1fr)] [&:has(>_.paside)]:grid [&:has(>_.paside)]:grid-cols-[minmax(0,_1fr)_minmax(340px,_32%)] max-[1180px]:[&:has(>_.paside)]:grid-cols-[minmax(0,_1fr)]"
    >
      <div class="flex min-w-0 [flex:999_1_520px] flex-col gap-5 max-[760px]:gap-4">
        <Tabs
          v-model="tab"
          :items="tabs"
          :label="title"
        />
        <section
          v-if="tab === listTab"
          class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
          style="padding: 0; gap: 0"
          data-testid="budget-list"
        >
          <div
            class="sch flex flex-wrap items-baseline justify-between gap-2"
            style="padding: 16px 20px 12px"
          >
            <h2 class="m-0 text-15 font-bold">
              {{ listTitle }}<HelpButton :text="[listHint, note].filter(Boolean).join('\n')" />
            </h2>
            <span
              class="text-12 text-ink-3 tabular-nums"
              data-testid="budget-sumline"
              >{{ sumLine }}</span
            >
          </div>
          <div
            v-if="rows.length"
            class="overflow-x-auto"
          >
            <div class="min-w-180 max-[760px]:min-w-0">
              <div
                class="gtr hd grid grid-cols-[minmax(0,_1fr)_48px] items-center border-t border-t-line max-[760px]:mx-0 max-[760px]:mt-0 max-[760px]:mb-2.5 max-[760px]:hidden max-[760px]:items-start max-[760px]:rounded-card max-[760px]:border max-[760px]:border-line max-[760px]:bg-card"
                aria-hidden="true"
              >
                <div
                  class="focus-visible:outline-offset--2 grid w-full cursor-default grid-cols-[minmax(0,_1.4fr)_140px_minmax(0,_1fr)_minmax(0,_1.3fr)_130px] items-center gap-3 border-0 bg-transparent pt-2.5 pr-0 pb-2.5 pl-5 text-left text-12 font-semibold text-ink-3 focus-visible:[outline:2px_solid_var(--ink)] max-[760px]:grid-cols-[minmax(0,_1fr)_auto] max-[760px]:gap-2.5 max-[760px]:[grid-template-areas:'n_a'_'g_g'_'e_e']"
                >
                  <span>{{ cols.name }}</span
                  ><span
                    class="gta flex flex-col items-end gap-0.5 text-right whitespace-nowrap max-[760px]:[grid-area:a]"
                    >{{ cols.amount }}</span
                  ><span>{{ cols.acct }}</span><span>{{ cols.goal }}</span
                  ><span
                    class="text-right font-semibold whitespace-nowrap max-[760px]:flex max-[760px]:justify-between max-[760px]:gap-2 max-[760px]:text-12 max-[760px]:[grid-area:e]"
                    >{{ cols.end }}</span
                  >
                </div>
              </div>
              <GoalRow
                v-for="r in rows"
                :key="r.id"
                :data-testid="`item-${r.id}`"
                :name="r.name"
                :sub="r.sub"
                :tags="r.tags"
                :amount="r.amount"
                :amount-sub="r.amountSub"
                :acct="r.acct"
                :goal="r.goal"
                :end="r.end"
                :end-label="endLabel"
                :on="selected === r.id"
                :edit-label="t('budget.editItem', { name: r.name })"
                @pick="selected = r.id"
                @edit="emit('edit', r.id)"
              />
            </div>
          </div>
          <div
            v-else
            style="padding: 0 20px"
          >
            <EmptyState :title="empty" />
          </div>
          <div
            style="
              display: flex;
              flex-wrap: wrap;
              align-items: center;
              gap: 8px 16px;
              padding: 12px 20px;
              border-top: 1px solid var(--line);
            "
          >
            <b>{{ t('budget.sum') }} <span class="tabular-nums">{{ total.amount }}</span></b>
            <span
              class="text-12 text-ink-3"
              data-testid="budget-status"
              :style="{ color: ink(total.tone) }"
              >{{ total.msg }}</span
            >
            <span style="flex-grow: 1" />
            <Button
              sm
              icon="plus"
              @click="emit('add')"
              >{{ addLabel }}</Button
            >
          </div>
        </section>
        <slot
          v-else
          name="tab"
        />
      </div>

      <aside
        class="paside flex min-w-0 [flex:0_0_340px] flex-col gap-4"
        :aria-label="t('budget.v.asideLabel')"
      >
        <section
          v-if="detail"
          class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
          data-testid="budget-detail"
          style="gap: 14px"
        >
          <div style="display: flex; flex-direction: column; gap: 3px">
            <span
              class="text-12 text-ink-3"
              style="font-size: 12px"
              >{{ detail.kicker }}</span
            >
            <h2 style="margin: 0; font-size: 18px; font-weight: 700; overflow-wrap: anywhere">
              {{ detail.name }}
            </h2>
            <span
              v-if="detail.line"
              class="text-12 text-ink-3"
              >{{ detail.line }}</span
            >
          </div>
          <MiniBars
            v-if="detail.bars.length"
            :bars="detail.bars"
            :label="detail.chartLabel"
            width="100%"
            current="var(--send)"
            soft="var(--send-bg)"
            :goal="detail.goal"
            :height="130"
            :legend="detail.legend"
          />
          <p
            v-else
            class="text-12 text-ink-3"
            style="margin: 0"
          >
            {{ detail.noChart }}
          </p>
          <dl
            class="kvl m-0 grid grid-cols-[auto_1fr] gap-x-3.5 gap-y-2 rounded-[10px] p-0 text-13 [background:none]"
          >
            <template
              v-for="r in detail.rows"
              :key="r.k"
              ><dt class="text-ink-3">{{ r.k }}</dt>
              <dd
                class="m-0 text-right wrap-anywhere text-ink"
                :class="{ 'font-bold': r.strong }"
              >
                {{ r.v }}
              </dd></template
            >
          </dl>
          <Button
            kind="pri"
            icon="pencil"
            data-testid="budget-detail-edit"
            @click="emit('edit', selected!)"
            >{{ detail.editLabel }}</Button
          >
        </section>
        <section
          v-else
          class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
        >
          <EmptyState :title="empty" />
        </section>
      </aside>
    </div>
    <!-- the page's dialogs -->
    <slot />
  </main>
</template>
