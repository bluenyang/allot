<script setup lang="ts">
import IconButton from '../../../../components/ui/IconButton.vue'
import Mark from '../../../../components/ui/Mark.vue'
import Pill from '../../../../components/ui/Pill.vue'
import RoundStrip from '../../../../components/ui/RoundStrip.vue'
import { t } from '../../../../i18n'
import type { ActualOf } from '../../../../lib/actuals'
import { vEll } from '../../../../lib/ell'
import type { InstCardData } from '../instCard'

defineProps<{ c: InstCardData; opened: boolean }>()
const emit = defineEmits<{
  toggle: []
  edit: [s: InstCardData['i']['s']]
  actual: [of: Extract<ActualOf, { kind: 'round' }>, name: string]
}>()
</script>

<template>
  <div
    data-testid="spi"
    class="group/spi flex flex-col gap-3 border-t border-t-line px-5 py-4 max-[760px]:pr-3.5 max-[760px]:pl-3.5"
    :data-off="c.off || undefined"
    :data-spending="c.i.s.id"
  >
    <div
      data-testid="spi1"
      class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 group-data-off/spi:opacity-75"
    >
      <span class="flex min-w-0 [flex:1_1_160px] flex-col gap-0.5"
        ><b
          data-testid="spnm"
          v-ell
          class="block max-w-full min-w-0 overflow-hidden text-15 text-15! font-semibold text-ellipsis whitespace-nowrap"
          >{{ c.i.s.name }}</b
        ><small
          v-ell
          class="block max-w-full min-w-0 overflow-hidden text-12 text-ellipsis whitespace-nowrap text-ink-3"
          >{{ c.note }}</small
        ></span
      >
      <span class="flex flex-wrap items-center justify-end gap-2.5 gap-2.5!">
        <span class="flex flex-col items-end gap-0.5"
          ><b class="text-15 font-bold whitespace-nowrap text-spend-ink tabular-nums">{{
            c.amount
          }}</b
          ><small class="text-11 text-ink-3">{{ c.eachLbl }}</small></span
        >
        <Mark
          v-if="c.mk"
          :mark="c.mk"
          focusable
        /><Pill
          v-else
          :tone="c.off ? 'none' : 'brand'"
          >{{ c.state }}</Pill
        >
      </span>
    </div>
    <RoundStrip
      :cells="c.cells"
      :legend="c.legend"
      :label="
        t(c.i.s.how === 'buffer' ? 'spending.d22.stripLabelBuffer' : 'spending.d22.stripLabel', {
          name: c.i.s.name,
          done: c.i.paidN,
          n: c.i.n,
        })
      "
      :off="c.off"
    />
    <!-- rule 6: the row's actions are icons in one zone: 실제 금액, 회차 보기 (opens the rounds), 고치기 -->
    <span
      data-racts
      class="group/racts inline-flex flex-none items-center justify-end gap-2.5 self-end"
      ><span class="inline-flex items-center justify-end gap-0.5">
        <IconButton
          v-if="c.of"
          icon="receipt"
          sm
          :kind="c.mk?.cls === 'ok' ? undefined : 'pri'"
          :label="`${c.i.s.name} ${c.mk?.cls === 'ok' ? t('actual.fix') : t('actual.write')}`"
          :tip="c.mk?.cls === 'ok' ? t('actual.fix') : t('actual.write')"
          @click="emit('actual', c.of, c.i.s.name)"
        />
        <IconButton
          :icon="opened ? 'chev-d' : 'chev-r'"
          sm
          :expanded="opened ? 'true' : 'false'"
          :label="`${c.i.s.name} ${opened ? t('spending.d22.hideRounds') : t('spending.d22.showRounds')}`"
          :tip="opened ? t('spending.d22.hideRounds') : t('spending.d22.showRounds')"
          @click="emit('toggle')"
        />
        <IconButton
          icon="pencil"
          sm
          :label="t('common.editLabel', { name: c.i.s.name })"
          :tip="t('kit.edit')"
          @click="emit('edit', c.i.s)"
        /> </span
    ></span>

    <slot />
  </div>
</template>
