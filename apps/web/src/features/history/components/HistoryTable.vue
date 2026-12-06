<script setup lang="ts">
import Button from '../../../components/ui/Button.vue'
import DiffLine from '../../../components/ui/DiffLine.vue'
import EmptyState from '../../../components/ui/EmptyState.vue'
import IconButton from '../../../components/ui/IconButton.vue'
import Pill from '../../../components/ui/Pill.vue'
import { t } from '../../../i18n'
import { vEll } from '../../../lib/ell'
import { useHistoryPage } from '../context'
import { actorOf, areaOf, dayOf, isAi, timeOf } from '../useHistoryText'
import ChangeDetail from './ChangeDetail.vue'

const { data, filters, text, revert } = useHistoryPage()
const { sets, open, busy, more, period, load, toggle } = data
const { shown } = filters
const { parts, lineOf, summary } = text
const { openAsk } = revert
</script>

<template>
  <section
    data-scard
    class="scard group/scard flex min-w-0 flex-col gap-2 overflow-hidden rounded-card border border-line bg-card p-0 max-[760px]:p-3"
  >
    <div
      class="grid grid-cols-[130px_minmax(0,_1.6fr)_minmax(0,_1.5fr)_140px_170px] items-center gap-3 px-5 py-3 text-12 font-semibold text-ink-3"
      aria-hidden="true"
    >
      <span>{{ t('history.col.when') }}</span><span>{{ t('history.col.what') }}</span
      ><span>{{ t('history.col.diff') }}</span><span>{{ t('history.col.who') }}</span><span></span>
    </div>
    <ul
      class="m-0 list-none p-0"
      :aria-label="t('history.listLabel')"
    >
      <li
        class="border-t border-t-line"
        v-for="s in shown"
        :key="s.id"
        :class="{ 'bg-brand-soft': s.revertOf }"
        :data-set="s.id"
      >
        <div
          class="grid grid-cols-[130px_minmax(0,_1.6fr)_minmax(0,_1.5fr)_140px_170px] items-center gap-3 px-5 py-3 text-14"
        >
          <span class="flex min-w-0 flex-col gap-0.5"
            ><span class="tabular-nums">{{ dayOf(s.at) }}</span
            ><small class="text-12 text-ink-3 tabular-nums">{{ timeOf(s.at) }}</small></span
          >
          <span class="flex min-w-0 flex-col gap-0.5">
            <span class="flex flex-nowrap! flex-wrap items-center gap-1.5! gap-2.5"
              ><span
                class="block max-w-full min-w-0 overflow-hidden text-ellipsis whitespace-nowrap"
                v-ell
                ><span class="text-13 text-ink-3">{{ parts(s).op }}</span
                ><template v-if="parts(s).target">
                  ·
                  <b
                    class="font-semibold"
                    :class="{ 'text-ink-3 [text-decoration:line-through]': !!s.revertedBy }"
                    >{{ parts(s).target }}</b
                  ></template
                ></span
              >
              <Pill v-if="s.revertedBy">{{ t('history.revertOf') }}</Pill></span
            >
            <small class="text-12 text-ink-3">{{ areaOf(s) }}</small>
          </span>
          <span
            ><DiffLine
              v-if="lineOf(s).diff"
              :from="lineOf(s).diff!.from"
              :to="lineOf(s).diff!.to"
            /><span
              v-else
              class="text-12 text-ink-3"
              >{{ lineOf(s).text }}</span
            ></span
          >
          <span><Pill :tone="isAi(s) ? 'brand' : 'none'">{{ actorOf(s) }}</Pill></span>
          <span class="flex items-center justify-end gap-1">
            <IconButton
              icon="chev-d"
              sm
              :label="t('history.openLabel', { title: summary(s) })"
              :expanded="open.has(s.id) ? 'true' : 'false'"
              @click="toggle(s.id)"
            />
            <span
              v-if="s.revertedBy"
              class="text-12 text-ink-3"
              >{{ t('history.revertedHint') }}</span
            >
            <IconButton
              v-else
              icon="undo"
              sm
              :label="t('history.revertBtn')"
              :disabled="busy"
              @click="openAsk(s)"
            />
          </span>
        </div>
        <ChangeDetail
          v-if="open.has(s.id)"
          :set="s"
        />
      </li>
    </ul>
    <EmptyState
      v-if="!sets.length && !busy"
      :title="period === 'all' ? t('history.empty') : t('history.emptyPeriod')"
    />
    <EmptyState
      v-else-if="sets.length && !shown.length && more"
      data-more
      :title="t('history.emptyLoaded')"
      :hint="t('history.emptyLoadedHint')"
    />
    <EmptyState
      v-else-if="sets.length && !shown.length"
      :title="t('history.emptyFiltered')"
      :hint="t('history.emptyFilteredHint')"
    />
    <div
      v-if="more && sets.length"
      class="flex justify-center border-t border-t-line p-3"
    >
      <Button
        sm
        :disabled="busy"
        @click="load(false)"
        >{{ t('history.more') }}</Button
      >
    </div>
  </section>
</template>
