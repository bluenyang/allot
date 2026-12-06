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
const { lineOf, summary } = text
const { openAsk } = revert
</script>

<template>
  <ul
    class="m-0 flex list-none flex-col gap-2.5 p-0"
    :aria-label="t('history.listLabel')"
  >
    <li
      class="flex flex-col gap-2 rounded-card border border-line bg-card px-3.5 py-3"
      v-for="s in shown"
      :key="s.id"
      :class="[{ 'bg-brand-soft!': s.revertOf }]"
      :data-set="s.id"
    >
      <div class="flex items-start justify-between gap-2.5">
        <span class="flex min-w-0 flex-col gap-0.5"
          ><b
            class="block max-w-full min-w-0 overflow-hidden text-15 font-semibold text-ellipsis whitespace-nowrap"
            v-ell
            :class="{ 'text-ink-3 [text-decoration:line-through]': !!s.revertedBy }"
            >{{ summary(s) }}</b
          ><small class="text-12 text-ink-3 tabular-nums"
            >{{ dayOf(s.at) }} {{ timeOf(s.at) }} · {{ areaOf(s) }}</small
          ></span
        >
        <Pill :tone="isAi(s) ? 'brand' : 'none'">{{ actorOf(s) }}</Pill>
      </div>
      <div class="flex items-center justify-between gap-2.5">
        <DiffLine
          v-if="lineOf(s).diff"
          :from="lineOf(s).diff!.from"
          :to="lineOf(s).diff!.to"
        /><span
          v-else
          class="text-12 text-ink-3"
          >{{ lineOf(s).text }}</span
        >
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
    data-card
    class="group/card rounded-card border border-line bg-card"
    :title="period === 'all' ? t('history.empty') : t('history.emptyPeriod')"
  />
  <EmptyState
    v-else-if="sets.length && !shown.length && more"
    data-card
    class="group/card rounded-card border border-line bg-card"
    data-more
    :title="t('history.emptyLoaded')"
    :hint="t('history.emptyLoadedHint')"
  />
  <EmptyState
    v-else-if="sets.length && !shown.length"
    data-card
    class="group/card rounded-card border border-line bg-card"
    :title="t('history.emptyFiltered')"
    :hint="t('history.emptyFilteredHint')"
  />
  <div
    v-if="more && sets.length"
    class="flex justify-center"
  >
    <Button
      :disabled="busy"
      @click="load(false)"
      >{{ t('history.more') }}</Button
    >
  </div>
</template>
