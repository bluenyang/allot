<script setup lang="ts">
import Dropdown from '../../../../components/ui/Dropdown.vue'
import Icon from '../../../../components/ui/Icon.vue'
import Seg from '../../../../components/ui/Seg.vue'
import TextInput from '../../../../components/ui/TextInput.vue'
import { t } from '../../../../i18n'
import { periodLabel } from '../../../../lib/month'
import type { SubsRows } from '../useSubsRows'

const props = defineProps<{ ym: string; rows: SubsRows }>()
const { status, statusOpts, q, cat, catOpts, path, pathOpts, shown } = props.rows
</script>

<template>
  <div
    data-ltool
    class="group/ltool flex flex-wrap items-center gap-2 border-b border-b-pale bg-panel px-5 py-2.5 max-[760px]:pr-3.5 max-[760px]:pl-3.5"
  >
    <Seg
      class="max-w-full! overflow-x-auto!"
      v-model="status"
      :items="statusOpts"
      :label="t('subscriptions.byStatus')"
    />
    <span
      data-spsearch
      class="group/spsearch inline-flex items-center gap-1.5 text-ink-3 max-[760px]:w-full"
      ><Icon
        name="search"
        :size="16" /><TextInput
        v-model="q"
        type="search"
        :aria-label="t('subscriptions.searchLabel')"
        :placeholder="t('subscriptions.searchPh')"
    /></span>
    <Dropdown
      v-model="cat"
      :options="catOpts"
      :title="t('subscriptions.category')"
    />
    <Dropdown
      v-model="path"
      :options="pathOpts"
      :title="t('subscriptions.path')"
    />
    <span class="grow" />
    <span class="text-12 text-ink-3 tabular-nums"
      >{{ periodLabel(ym) || ym.replace('-', '. ') }} ·
      {{ t('subscriptions.count', { n: shown.length }) }}</span
    >
  </div>
</template>
