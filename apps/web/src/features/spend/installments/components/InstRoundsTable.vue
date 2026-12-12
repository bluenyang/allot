<script setup lang="ts">
import IconButton from '../../../../components/ui/IconButton.vue'
import Pill from '../../../../components/ui/Pill.vue'
import { t } from '../../../../i18n'
import type { ActualOf } from '../../../../lib/actuals'
import { fmtMoney } from '../../../../lib/display'
import { vTip } from '../../../../lib/tooltip'
import type { InstDetailData } from '../instDetail'

defineProps<{ det: InstDetailData }>()
const emit = defineEmits<{
  editRound: [no: number]
  actual: [of: Extract<ActualOf, { kind: 'round' }>, name: string]
}>()
const ST_TONE: Record<string, 'in' | 'warn' | 'none'> = {
  paid: 'in',
  next: 'warn',
  left: 'none',
  merged: 'none',
}
</script>

<template>
  <div class="relative overflow-x-auto">
    <table
      data-testid="sptbl"
      class="w-full border-collapse text-14"
    >
      <thead>
        <tr>
          <th
            class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
            scope="col"
          >
            {{ t('spending.inst.col.round') }}
          </th>
          <th
            class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
            scope="col"
          >
            {{ t(det.s.how === 'buffer' ? 'spending.inst.colRefill' : 'spending.inst.col.date') }}
          </th>
          <th
            scope="col"
            class="r border-b border-b-line px-3.5 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
          >
            {{ t('spending.inst.col.amount') }}
          </th>
          <th
            class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
            scope="col"
          >
            {{ t('spending.inst.col.reflect') }}
          </th>
          <th
            class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
            scope="col"
          >
            {{ t('spending.inst.col.state') }}
          </th>
          <th
            scope="col"
            class="r border-b border-b-line px-3.5 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
          >
            <span class="sr-only">{{ t('common.edit') }}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="x in det.rounds"
          :key="x.r.no"
          class="group/sprow"
          :data-off="x.st === 'merged' || undefined"
        >
          <td
            class="border-b border-b-pale px-3.5 py-2.5 align-middle tabular-nums group-data-off/sprow:text-ink-3 first:pl-5 last:pr-5"
          >
            {{ x.label }}
          </td>
          <td
            class="border-b border-b-pale px-3.5 py-2.5 align-middle tabular-nums group-data-off/sprow:text-ink-3 first:pl-5 last:pr-5"
            :data-paid-in="x.paidIn ? x.rym : undefined"
          >
            {{ x.r.date
            }}<small
              v-if="x.paidIn"
              class="block text-12 font-normal text-ink-3"
              >{{ x.paidIn }}</small
            >
          </td>
          <td
            class="r border-b border-b-pale px-3.5 py-2.5 text-right align-middle font-semibold tabular-nums group-data-off/sprow:text-ink-3 first:pl-5 last:pr-5"
          >
            {{ fmtMoney(x.r.amount)
            }}<small
              v-if="x.r.edited && x.st !== 'merged'"
              v-tip="t('spending.inst.editedTitle')"
              class="text-12 text-ink-3"
              tabindex="0"
              >{{ t('spending.inst.edited') }}</small
            >
            <small
              :class="x.mk.dfg"
              v-if="x.mk?.cls === 'ok' && x.mk.hasD"
              class="block text-12 font-normal text-ink-3"
              >{{ x.mk.actL }} · {{ x.mk.d }}</small
            >
          </td>
          <td
            class="border-b border-b-pale px-3.5 py-2.5 align-middle group-data-off/sprow:text-ink-3 first:pl-5 last:pr-5"
          >
            {{ x.reflect }}
          </td>
          <td
            class="border-b border-b-pale px-3.5 py-2.5 align-middle group-data-off/sprow:text-ink-3 first:pl-5 last:pr-5"
          >
            <Pill :tone="ST_TONE[x.st]">{{
              t(`spending.inst.st.${x.st}` as 'spending.inst.st.paid')
            }}</Pill>
          </td>
          <td
            class="r border-b border-b-pale px-3.5 py-2.5 text-right align-middle group-data-off/sprow:text-ink-3 first:pl-5 last:pr-5"
          >
            <span class="flex flex-nowrap! flex-wrap items-center justify-end gap-1! gap-2.5">
              <IconButton
                v-if="x.of && x.mk"
                icon="receipt"
                sm
                :label="`${det.s.name} ${x.label} ${x.mk.cls === 'ok' ? t('actual.fix') : t('actual.write')}`"
                @click="emit('actual', x.of, `${det.s.name} ${x.label}`)"
              />
              <IconButton
                v-if="x.st !== 'merged'"
                icon="pencil"
                sm
                :label="
                  t('common.editLabel', {
                    name:
                      x.r.no <= det.s.count
                        ? t('spending.inst.roundName', { no: x.r.no })
                        : x.label,
                  })
                "
                @click="emit('editRound', x.r.no)"
              />
            </span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
