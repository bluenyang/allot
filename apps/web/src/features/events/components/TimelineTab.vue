<script setup lang="ts">
import Button from '../../../components/ui/Button.vue'
import Dropdown from '../../../components/ui/Dropdown.vue'
import EmptyState from '../../../components/ui/EmptyState.vue'
import HelpButton from '../../../components/ui/HelpButton.vue'
import LedgerRow from '../../../components/ui/LedgerRow.vue'
import Switch from '../../../components/ui/Switch.vue'
import { t } from '../../../i18n'
import { eventKindLabel } from '../../../lib/labels'
import { useEventsPage } from '../context'
import { stateLabel } from '../labels'
import { cycle, stateAria, whenMonth } from '../useTimelineModel'

const { tl, ed } = useEventsPage()
const { kindFilter, kindOpts, hideDone, filtered, years, isFiltered } = tl
const { evEd } = ed
</script>

<template>
  <section
    data-evday
    data-scard
    class="group/evday group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    data-testid="events-timeline"
  >
    <div class="flex flex-wrap items-center gap-2.5">
      <Dropdown
        v-model="kindFilter"
        :options="kindOpts"
        :title="t('timeline.category')"
        data-testid="ev-filter"
      />
      <Switch
        v-model="hideDone"
        :label="t('timeline.hideDone')"
      />
      <span
        class="text-12 text-ink-3"
        aria-hidden="true"
        >{{ t('timeline.hideDone') }}</span
      >
      <span class="ml-auto text-12 text-ink-3 tabular-nums">{{
        t('timeline.count', { n: filtered.length })
      }}</span
      ><HelpButton :text="t('timeline.lede')" />
      <Button
        sm
        icon="plus"
        data-testid="event-add"
        @click="evEd = null"
        >{{ t('timeline.addEvent') }}</Button
      >
    </div>
    <template
      v-for="[y, list] in years"
      :key="y"
    >
      <h3 class="mx-0 mt-1.5 mb-0 px-0 pt-2 pb-0.5 text-13 font-bold text-ink-3 tabular-nums">
        {{ y }}
      </h3>
      <div
        data-testid="evrow"
        v-for="e in list"
        :key="e.id"
        data-evrow
        class="flex items-center gap-2.5 border-t border-t-line"
        :data-id="e.id"
      >
        <LedgerRow
          :lead="whenMonth(e.when)"
          :name="e.title"
          :chip="{ text: eventKindLabel(e.kind) }"
          pick
          :label="t('common.editLabel', { name: e.title })"
          @pick="evEd = e"
        />
        <button
          class="inline-flex min-h-8 flex-none cursor-pointer items-center rounded-full border border-line bg-card px-3 py-0 text-12 font-semibold text-ink-2 hover:border-line-2"
          type="button"
          :class="[e.state]"
          :aria-label="stateAria(e.state)"
          @click="cycle(e)"
        >
          {{ stateLabel(e.state) }}
        </button>
      </div>
    </template>
    <EmptyState
      v-if="!years.length"
      :title="isFiltered ? t('timeline.emptyFiltered') : t('timeline.empty')"
      :hint="isFiltered ? t('timeline.emptyFilteredHint') : undefined"
    />
  </section>
</template>
