<script setup lang="ts">
import Mark from '../../../../components/ui/Mark.vue'
import Pill from '../../../../components/ui/Pill.vue'
import type { RowAct } from '../../../../components/ui/RowActions.vue'
import RowActions from '../../../../components/ui/RowActions.vue'
import { t } from '../../../../i18n'
import { fmtDate, fmtMoney } from '../../../../lib/display'
import { vEll } from '../../../../lib/ell'
import { actualText } from '../rowActs'
import type { GeneralRow } from '../useGeneralRows'

defineProps<{ shown: GeneralRow[]; acts: (r: GeneralRow) => (RowAct | null)[] }>()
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
            scope="col"
            class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
          >
            {{ t('spending.gen.col.bought') }}
          </th>
          <th
            class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
            scope="col"
          >
            {{ t('spending.d22.colName') }}
          </th>
          <th
            scope="col"
            class="r border-b border-b-line px-3.5 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
          >
            {{ t('spending.d22.colExpected') }}
          </th>
          <th
            scope="col"
            class="r border-b border-b-line px-3.5 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
          >
            {{ t('spending.d22.colActual') }}
          </th>
          <th
            scope="col"
            class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
          >
            {{ t('spending.gen.col.reflect') }}
          </th>
          <th
            scope="col"
            class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
          >
            {{ t('spending.gen.col.state') }}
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
          :key="r.s.id"
          class="group/sprow"
          :data-off="r.st === 'cancelled' || undefined"
          :data-spending="r.s.id"
        >
          <td
            class="border-b border-b-pale px-3.5 py-2.5 align-middle whitespace-nowrap text-ink-3! tabular-nums group-data-off/sprow:text-ink-3 first:pl-5 last:pr-5"
          >
            {{ fmtDate(r.s.bought) }}
          </td>
          <td
            class="w-full max-w-0 border-b border-b-pale px-3.5 py-2.5 align-middle group-data-off/sprow:text-ink-3 first:pl-5 last:pr-5"
          >
            <b
              data-testid="spnm"
              v-ell
              class="block max-w-full min-w-0 overflow-hidden font-semibold text-ellipsis whitespace-nowrap"
              >{{ r.s.name }}</b
            ><small
              v-ell
              class="block max-w-full min-w-0 overflow-hidden text-12 font-normal text-ellipsis whitespace-nowrap text-ink-3"
              >{{ [r.s.category, r.pay, r.s.note].filter(Boolean).join(' · ') }}</small
            >
          </td>
          <td
            class="r border-b border-b-pale px-3.5 py-2.5 text-right align-middle whitespace-nowrap text-ink-3! tabular-nums group-data-off/sprow:text-ink-3 first:pl-5 last:pr-5"
          >
            {{ fmtMoney(r.krw)
            }}<small
              v-if="r.orig"
              class="block text-12 font-normal text-ink-3"
              >{{ r.orig }}</small
            >
          </td>
          <td
            class="r border-b border-b-pale px-3.5 py-2.5 text-right align-middle whitespace-nowrap tabular-nums group-data-off/sprow:text-ink-3 first:pl-5 last:pr-5"
          >
            <b :class="r.mk?.cls === 'ok' ? 'text-spend-ink' : 'text-ink-3'">{{ actualText(r) }}</b
            ><small
              :class="r.mk.dfg"
              v-if="r.mk?.hasD"
              class="block text-12 font-normal text-ink-3"
              >{{ r.mk.d }}</small
            >
          </td>
          <td
            class="border-b border-b-pale px-3.5 py-2.5 align-middle whitespace-nowrap group-data-off/sprow:text-ink-3 first:pl-5 last:pr-5"
            :data-paid-in="r.paidIn ? r.rym : undefined"
          >
            <span>{{ r.month }}</span
            ><small class="block text-12 font-normal text-ink-3">{{ r.where }}</small>
          </td>
          <td
            class="border-b border-b-pale px-3.5 py-2.5 align-middle group-data-off/sprow:text-ink-3 first:pl-5 last:pr-5"
          >
            <span class="flex flex-wrap items-center gap-1.5! gap-2.5"
              ><Mark
                v-if="r.mk"
                :mark="r.mk"
                focusable
              /><Pill
                v-if="r.st === 'billing'"
                tone="warn"
                >{{ t('spending.gen.state.billing') }}</Pill
              ><Pill
                v-else-if="r.st === 'planned' && r.mk?.cls !== 'ok'"
                tone="none"
                >{{ t('spending.gen.state.planned') }}</Pill
              ></span
            >
          </td>
          <td
            class="r border-b border-b-pale px-3.5 py-2.5 text-right align-middle whitespace-nowrap group-data-off/sprow:text-ink-3 first:pl-5 last:pr-5"
          >
            <span>
              <RowActions
                :slots="2"
                :items="acts(r)"
              />
            </span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
