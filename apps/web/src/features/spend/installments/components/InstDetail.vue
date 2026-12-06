<script setup lang="ts">
import Button from '../../../../components/ui/Button.vue'
import KvTiles from '../../../../components/ui/KvTiles.vue'
import Note from '../../../../components/ui/Note.vue'
import { t } from '../../../../i18n'
import type { ActualOf } from '../../../../lib/actuals'
import type { InstDetailData } from '../instDetail'
import InstRoundsTable from './InstRoundsTable.vue'

defineProps<{ det: InstDetailData; error: string; busy: boolean }>()
const emit = defineEmits<{
  edit: [s: InstDetailData['s']]
  payoff: []
  cancel: []
  resume: []
  editRound: [no: number]
  actual: [of: Extract<ActualOf, { kind: 'round' }>, name: string]
}>()
</script>

<template>
  <div
    data-testid="spdet"
    class="flex flex-col gap-3 rounded-[10px] border border-line bg-panel p-3.5"
    :data-detail="det.s.id"
  >
    <div class="flex flex-wrap items-center justify-between gap-2.5">
      <span class="text-12 text-ink-3">{{ det.sub }}</span>
      <span class="flex flex-wrap items-center gap-1.5! gap-2.5">
        <Button
          sm
          :aria-label="t('common.editLabel', { name: det.s.name })"
          @click="emit('edit', det.s)"
          >{{ t('common.edit') }}</Button
        >
        <Button
          v-if="det.leftN && !det.s.cancelled"
          sm
          @click="emit('payoff')"
          >{{ t('spending.inst.payoff') }}</Button
        >
        <Button
          v-if="!det.s.cancelled"
          sm
          kind="bad"
          @click="emit('cancel')"
          >{{ t('spending.inst.cancel') }}</Button
        >
        <Button
          v-else
          sm
          :disabled="busy"
          @click="emit('resume')"
          >{{ t('spending.inst.resume') }}</Button
        >
      </span>
    </div>
    <Note
      v-if="error"
      warn
      role="alert"
      >{{ error }}</Note
    >
    <KvTiles :items="det.stats" />
    <div class="flex flex-wrap gap-x-4.5 gap-y-1.5 text-13">
      <span
        ><span class="text-12 text-ink-3">{{ t('spending.inst.payLabel') }}</span>
        {{ det.pay }}</span
      ><span
        ><span class="text-12 text-ink-3">{{ t('spending.inst.whereLabel') }}</span>
        {{ det.where }}</span
      >
    </div>
    <InstRoundsTable
      :det="det"
      @edit-round="emit('editRound', $event)"
      @actual="(of, name) => emit('actual', of, name)"
    />
    <Note
      v-if="det.diffText"
      warn
      role="status"
      >{{ det.diffText }}</Note
    >
    <p
      v-for="(n, k) in det.notes"
      :key="k"
      class="m-0 text-12 text-ink-3"
    >
      {{ n }}
    </p>
    <p
      v-if="det.s.note"
      class="m-0 text-12 text-ink-3"
    >
      <b>{{ t('spending.inst.memo') }}</b> {{ det.s.note }}
    </p>
  </div>
</template>
