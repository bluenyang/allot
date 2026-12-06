<script setup lang="ts">
import type { PlanChange } from '@allot/core/data/types'

import EmptyState from '../../../../components/ui/EmptyState.vue'
import IconButton from '../../../../components/ui/IconButton.vue'
import Pill from '../../../../components/ui/Pill.vue'
import { t } from '../../../../i18n'
import { fmtDate } from '../../../../lib/display'
import { signed, toneOf } from '../subsRow'
import { useSubsChanges } from '../useSubsViews'

const emit = defineEmits<{ editChange: [c: PlanChange | null] }>()
const changeRows = useSubsChanges()
</script>

<template>
  <div
    data-testid="spchg"
    v-for="r in changeRows"
    :key="r.c.id"
    class="lgr flex w-full items-center gap-3 border-0 border-t border-t-line bg-transparent px-5 py-2.5 text-left text-ink max-[760px]:pr-3.5 max-[760px]:pl-3.5"
    :data-change="r.c.id"
  >
    <span class="min-w-9 min-w-21! flex-none text-13 text-ink-3 tabular-nums">{{
      r.c.effective ? fmtDate(r.c.effective) : t('subscriptions.noDate')
    }}</span>
    <span class="lgn flex min-w-0 flex-1 flex-col gap-0.5"
      ><b class="text-14 font-semibold">{{ r.title }}</b
      ><small class="text-12 text-ink-3">{{
        r.c.effective
          ? r.detail
          : [r.detail, t('subscriptions.undatedHint')].filter(Boolean).join(' · ')
      }}</small></span
    >
    <b
      :class="toneOf(r.effect)"
      v-if="r.effect !== null && Math.round(r.effect) !== 0"
      class="text-right text-14 font-semibold whitespace-nowrap tabular-nums"
      >{{ signed(Math.round(r.effect)) }}</b
    >
    <Pill
      v-else-if="!r.c.effective"
      tone="none"
      >{{ t('subscriptions.notApplied') }}</Pill
    >
    <IconButton
      icon="pencil"
      sm
      :label="t('subscriptions.editChangeLabel', { name: r.name })"
      @click="emit('editChange', r.c)"
    />
  </div>
  <EmptyState
    v-if="!changeRows.length"
    :title="t('subscriptions.noChanges')"
    :hint="t('subscriptions.noChangesHint')"
  />
</template>
