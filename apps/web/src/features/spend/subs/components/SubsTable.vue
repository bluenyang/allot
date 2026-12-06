<script setup lang="ts">
import Icon from '../../../../components/ui/Icon.vue'
import Pill from '../../../../components/ui/Pill.vue'
import RowActions from '../../../../components/ui/RowActions.vue'
import { t } from '../../../../i18n'
import { fmtDate, fmtMoney } from '../../../../lib/display'
import { vEll } from '../../../../lib/ell'
import { chargeText, nextChargeText, paidCell, rowActs, subLine, verifiedPill } from '../subsRow'
import type { Row } from '../useSubsRows'

defineProps<{ shown: readonly Row[]; today: string }>()
const emit = defineEmits<{ edit: [r: Row]; actual: [r: Row] }>()
const acts = (r: Row) =>
  rowActs(
    r,
    () => emit('actual', r),
    () => emit('edit', r),
  )
</script>

<template>
  <div class="relative overflow-x-auto max-[760px]:hidden!">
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
            {{ t('subscriptions.colService') }}
          </th>
          <th
            scope="col"
            class="r border-b border-b-line px-3.5 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
          >
            {{ t('subscriptions.colCharge') }}
          </th>
          <th
            scope="col"
            class="r border-b border-b-line px-3.5 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
          >
            {{ t('subscriptions.colMonthly') }}
          </th>
          <th
            scope="col"
            class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
          >
            {{ t('subscriptions.colNext') }}
          </th>
          <th
            scope="col"
            class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
          >
            {{ t('spending.d22.colState') }}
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
          v-for="r in shown"
          :key="r.base.id"
          class="group/sprow"
          :data-off="r.p.status === 'cancelled' || undefined"
          :data-sub="r.base.id"
        >
          <td
            class="w-full max-w-0 border-b border-b-pale px-3.5 py-2.5 align-middle group-data-off/sprow:text-ink-3 first:pl-5 last:pr-5"
          >
            <b
              data-testid="spnm"
              v-ell
              class="block max-w-full min-w-0 overflow-hidden font-semibold text-ellipsis whitespace-nowrap"
              >{{ r.p.name }}</b
            ><small
              v-ell
              class="block max-w-full min-w-0 overflow-hidden text-12 font-normal text-ellipsis whitespace-nowrap text-ink-3"
              >{{ subLine(r)
              }}<template v-if="r.pending">
                · {{ t('subscriptions.pendingChange') }}</template
              ></small
            >
          </td>
          <td
            class="r border-b border-b-pale px-3.5 py-2.5 text-right align-middle whitespace-nowrap text-ink-2! tabular-nums group-data-off/sprow:text-ink-3 first:pl-5 last:pr-5"
          >
            {{ chargeText(r) }}
          </td>
          <td
            class="r border-b border-b-pale px-3.5 py-2.5 text-right align-middle font-semibold whitespace-nowrap text-spend-ink! tabular-nums group-data-off/sprow:text-ink-3 first:pl-5 last:pr-5"
          >
            {{ r.p.status === 'active' ? fmtMoney(r.monthly) : '—' }}
          </td>
          <td
            class="border-b border-b-pale px-3.5 py-2.5 align-middle whitespace-nowrap tabular-nums group-data-off/sprow:text-ink-3 first:pl-5 last:pr-5"
          >
            {{ r.next ? fmtDate(r.next) : '—'
            }}<small
              v-if="r.nextCharge"
              class="block text-12 font-normal text-ink-3"
              data-testid="sub-next-charge"
              >{{ nextChargeText(r.nextCharge) }}</small
            >
          </td>
          <td
            class="border-b border-b-pale px-3.5 py-2.5 align-middle whitespace-nowrap group-data-off/sprow:text-ink-3 first:pl-5 last:pr-5"
          >
            <span class="flex flex-col items-start gap-1"
              ><Pill :tone="verifiedPill(r).tone">{{ verifiedPill(r).text }}</Pill>
              <span
                :class="paidCell(r, today).color"
                class="flex flex-nowrap! flex-wrap items-center gap-1.5! gap-2.5"
                ><Icon
                  :name="paidCell(r, today).icon"
                  :size="15"
                /><span class="text-13 tabular-nums">{{ paidCell(r, today).text }}</span></span
              ></span
            >
          </td>
          <td
            class="r border-b border-b-pale px-3.5 py-2.5 text-right align-middle whitespace-nowrap group-data-off/sprow:text-ink-3 first:pl-5 last:pr-5"
          >
            <RowActions
              :slots="2"
              :items="acts(r)"
            />
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
