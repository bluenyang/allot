<script setup lang="ts">
import { ymLabel } from '@allot/core/calc'
import type { Account } from '@allot/core/data/types'
import { computed } from 'vue'

import DataTable from '../../../../components/ui/DataTable.vue'
import HelpButton from '../../../../components/ui/HelpButton.vue'
import Pill from '../../../../components/ui/Pill.vue'
// The 12 months forecast from the last balance record of an account (AccountSheet) with the goal and yearly-limit lines.
import { t } from '../../../../i18n'
import { fmtMoney } from '../../../../lib/display'
import { hasPeriod, periodLabel } from '../../../../lib/month'

const props = defineProps<{
  acc: Account
  rows: { ym: string; inflow: number; outflow: number; end: number }[] | null
  goalYm: string | null
  limit: { sum: number; limit: number; state: 'over' | 'near' | null } | null
  year: number
}>()

// the forecast as a kit table: the month (with the goal mark and the month's dates), in, out, the month-end balance
const projCols = computed(() => [
  { key: 'ym' as const, label: t('accounts.detail.colYm') },
  { key: 'inflow' as const, label: t('accounts.detail.colIn'), right: true },
  { key: 'outflow' as const, label: t('accounts.detail.colOut'), right: true },
  { key: 'end' as const, label: t('accounts.detail.colEnd'), right: true, strong: true },
])
const projRows = computed(() =>
  (props.rows ?? []).map((r) => ({
    ym: r.ym,
    inflow: r.inflow ? fmtMoney(r.inflow) : '—',
    outflow: r.outflow ? fmtMoney(r.outflow) : '—',
    end: fmtMoney(r.end),
  })),
)
</script>

<template>
  <div
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
    data-testid="account-forecast"
  >
    <b
      >{{ t('accounts.detail.projTitle')
      }}<HelpButton
        v-if="rows"
        :text="t('accounts.detail.projNote')"
    /></b>
    <span
      v-if="!rows"
      class="m-0 text-13 leading-[1.45] text-ink-3"
      >{{ t('accounts.detail.noBalance') }}</span
    >
    <template v-else>
      <span
        v-if="acc.goal !== null && acc.goal !== undefined"
        class="m-0 text-13 leading-[1.45] text-ink-3 tabular-nums"
        >{{
          goalYm
            ? t('accounts.detail.goalLine', { goal: fmtMoney(acc.goal), ym: ymLabel(goalYm) })
            : t('accounts.detail.goalNone', { goal: fmtMoney(acc.goal) })
        }}</span
      >
      <span
        :class="limit.state ? 'text-warn-ink' : undefined"
        v-if="limit"
        class="m-0 text-13 leading-[1.45] text-ink-3 tabular-nums"
        data-testid="limit-line"
      >
        {{
          t('accounts.detail.limitLine', {
            year,
            sum: fmtMoney(limit.sum),
            limit: fmtMoney(limit.limit),
          })
        }}<template v-if="limit.state">
          ·
          {{
            limit.state === 'over' ? t('accounts.detail.limitOver') : t('accounts.detail.limitNear')
          }}</template
        >
      </span>
      <DataTable
        :columns="projCols"
        :rows="projRows"
        row-key="ym"
      >
        <template #cell="{ row, col }">
          <span
            v-if="col === 'ym'"
            class="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums"
          >
            {{ ymLabel(row.ym)
            }}<Pill
              v-if="goalYm === row.ym"
              tone="brand"
              >{{ t('accounts.detail.goalMark') }}</Pill
            >
            <small
              v-if="hasPeriod"
              class="m-0 [flex-basis:100%] text-13 leading-[1.45] text-ink-3"
              data-testid="forecast-period"
              >{{ periodLabel(row.ym) }}</small
            >
          </span>
          <template v-else>{{ row[col] }}</template>
        </template>
      </DataTable>
    </template>
  </div>
</template>
