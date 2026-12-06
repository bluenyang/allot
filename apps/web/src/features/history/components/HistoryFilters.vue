<script setup lang="ts">
import Chips from '../../../components/ui/Chips.vue'
import DateField from '../../../components/ui/DateField.vue'
import Dropdown from '../../../components/ui/Dropdown.vue'
import HelpButton from '../../../components/ui/HelpButton.vue'
import SearchField from '../../../components/ui/SearchField.vue'
import Seg from '../../../components/ui/Seg.vue'
import { t } from '../../../i18n'
import { useHistoryPage } from '../context'

const { today, data, filters } = useHistoryPage()
const { phone, period, pFrom, pTo, periodOpts } = data
const { area, areaItems, query, actor, kind, kindOpts, actorOpts, shown } = filters
</script>

<template>
  <div
    data-hbar
    class="group/hbar flex flex-wrap items-center justify-between gap-2.5"
  >
    <Chips
      v-model="area"
      :items="areaItems"
      :label="t('history.areaLabel')"
      :data-hchips="phone ? '' : undefined"
      :class="{
        'group/hchips max-[760px]:-mx-4 max-[760px]:my-0 max-[760px]:flex-nowrap max-[760px]:overflow-x-auto max-[760px]:px-4 max-[760px]:pt-0 max-[760px]:pb-0.5':
          phone,
      }"
    />
    <SearchField
      v-model="query"
      :label="t('history.search')"
      :placeholder="t('history.searchPh')"
    />
  </div>
  <div class="flex flex-wrap items-center gap-x-2.5 gap-y-2">
    <Seg
      v-model="actor"
      :items="actorOpts"
      :label="t('history.actorFilter')"
    />
    <Dropdown
      v-model="kind"
      :options="kindOpts"
      :title="t('history.kindFilter')"
    />
    <Dropdown
      v-model="period"
      :options="periodOpts"
      :title="t('history.period')"
    />
    <span
      v-if="period === 'custom'"
      class="flex flex-wrap items-center gap-x-2.5 gap-y-2"
    >
      <span
        role="group"
        aria-labelledby="h-from"
        ><span
          id="h-from"
          class="sr-only"
          >{{ t('history.periodFrom') }}</span
        ><DateField
          v-model="pFrom"
          :today="today"
          clearable
          labelledby="h-from"
      /></span>
      <span
        aria-hidden="true"
        class="text-12 text-ink-3"
        >~</span
      >
      <span
        role="group"
        aria-labelledby="h-to"
        ><span
          id="h-to"
          class="sr-only"
          >{{ t('history.periodTo') }}</span
        ><DateField
          v-model="pTo"
          :today="today"
          clearable
          labelledby="h-to"
      /></span>
    </span>
    <span class="ml-auto text-12 text-ink-3"
      >{{ t('history.count', { n: shown.length })
      }}<HelpButton :text="`${t('history.desc')}\n${t('history.loadedHint')}`"
    /></span>
  </div>
</template>
