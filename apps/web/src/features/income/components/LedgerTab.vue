<script setup lang="ts">
import { toRefs } from 'vue'

import Button from '../../../components/ui/Button.vue'
import Ell from '../../../components/ui/Ell.vue'
import EmptyState from '../../../components/ui/EmptyState.vue'
import HelpButton from '../../../components/ui/HelpButton.vue'
import Mark from '../../../components/ui/Mark.vue'
import RowActions from '../../../components/ui/RowActions.vue'
import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { vEll } from '../../../lib/ell'
import { accountName, diffInk, mdd, signed } from '../format'
import type { IncomeCtx } from '../useIncomePage'

const props = defineProps<{ ctx: IncomeCtx }>()
const { phone, rows, rowAct, ledgerMonths, monthName, income, fig, monthRows, extraEdit } = toRefs(
  props.ctx,
)
</script>

<template>
  <div
    data-testid="income-month"
    :class="phone ? 'flex flex-col gap-2.5' : ''"
  >
    <div
      v-if="!phone"
      class="overflow-x-auto"
    >
      <table class="w-full border-collapse text-14">
        <thead>
          <tr>
            <th
              class="border-b border-b-line px-4 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
              scope="col"
            >
              {{ t('income.colDate') }}
            </th>
            <th
              class="border-b border-b-line px-4 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
              scope="col"
            >
              {{ t('income.colName') }}
            </th>
            <th
              class="border-b border-b-line px-4 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
              scope="col"
            >
              {{ t('income.colAccount') }}
            </th>
            <th
              scope="col"
              class="r border-b border-b-line px-4 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
            >
              {{ t('income.colExpected') }}
            </th>
            <th
              scope="col"
              class="r border-b border-b-line px-4 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
            >
              {{ t('income.colGot') }}
            </th>
            <th
              class="border-b border-b-line px-4 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
              scope="col"
            >
              {{ t('income.colState') }}
            </th>
            <th
              class="border-b border-b-line px-4 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
              scope="col"
            >
              <span class="sr-only">{{ t('income.colAction') }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="r in rows"
            :key="r.key"
            :data-testid="
              r.line
                ? r.current
                  ? `inc-row-${r.line.key}`
                  : `inc-row-${r.ym}-${r.line.key}`
                : `inc-extra-${r.extra!.id}`
            "
            class="group/ltr"
            :data-cur="r.current || undefined"
          >
            <td
              class="border-b border-b-pale px-4 py-3 align-middle whitespace-nowrap text-ink-3 tabular-nums group-data-cur/ltr:bg-hover first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
            >
              {{ mdd(r.date) }}
            </td>
            <td
              class="w-full max-w-0 border-b border-b-pale px-4 py-3 align-middle group-data-cur/ltr:bg-hover first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
            >
              <b
                data-testid="nm"
                v-ell
                data-nm
                class="group/nm block max-w-full min-w-0 overflow-hidden font-semibold wrap-anywhere break-keep text-ellipsis whitespace-nowrap"
                >{{ r.name }}</b
              ><small
                v-ell
                class="block max-w-full min-w-0 overflow-hidden text-12 text-ellipsis whitespace-nowrap text-ink-3"
                >{{ r.note }}</small
              >
            </td>
            <td
              class="w-[60%] max-w-0 min-w-26 border-b border-b-pale px-4 py-3 align-middle group-data-cur/ltr:bg-hover first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
            >
              <Ell :text="accountName(r.accountId) || '—'" />
            </td>
            <td
              class="r border-b border-b-pale px-4 py-3 text-right align-middle whitespace-nowrap text-ink-3 tabular-nums group-data-cur/ltr:bg-hover first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
            >
              {{ r.expected }}
            </td>
            <td
              class="r border-b border-b-pale px-4 py-3 text-right align-middle font-semibold whitespace-nowrap text-income-ink tabular-nums group-data-cur/ltr:bg-hover first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
            >
              {{ r.got }}
            </td>
            <td
              class="border-b border-b-pale px-4 py-3 align-middle whitespace-nowrap group-data-cur/ltr:bg-hover first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
            >
              <Mark
                :mark="r.mark"
                focusable
              />
            </td>
            <td
              class="r border-b border-b-pale px-4 py-3 text-right align-middle whitespace-nowrap group-data-cur/ltr:bg-hover first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
            >
              <RowActions
                :slots="1"
                :items="[rowAct(r)]"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <template v-else>
      <div
        v-for="r in rows"
        :key="r.key"
        data-rcard
        class="group/rcard flex flex-col gap-2.5 rounded-card border border-line bg-card px-3.5 py-3"
        :data-testid="
          r.line
            ? r.current
              ? `inc-row-${r.line.key}`
              : `inc-row-${r.ym}-${r.line.key}`
            : `inc-extra-${r.extra!.id}`
        "
      >
        <div class="flex items-start justify-between gap-2.5">
          <span
            data-testid="nm"
            data-nm
            class="group/nm flex min-w-0 flex-col gap-0.5"
            ><b
              class="block max-w-full min-w-0 overflow-hidden text-15 font-semibold wrap-anywhere break-keep text-ellipsis whitespace-nowrap"
              v-ell
              >{{ r.name }}</b
            ><small
              class="block max-w-full min-w-0 overflow-hidden text-12 text-ellipsis whitespace-nowrap text-ink-3"
              v-ell
              >{{ mdd(r.date) }} · {{ r.note }}</small
            ></span
          ><Mark
            :mark="r.mark"
            focusable
          />
        </div>
        <div
          data-rcb
          class="group/rcb flex items-center justify-between gap-2.5"
        >
          <span
            data-testid="nm"
            data-nm
            class="group/nm flex min-w-0 flex-col gap-0.5"
            ><small class="text-12 text-ink-3">{{ t('income.colExpected') }} {{ r.expected }}</small
            ><b
              class="text-16 font-bold wrap-anywhere break-keep whitespace-nowrap text-income-ink tabular-nums"
              >{{ r.got }}</b
            ></span
          >
          <RowActions
            :slots="1"
            :items="[rowAct(r)]"
          />
        </div>
      </div>
    </template>
    <EmptyState
      v-if="!rows.length"
      :title="t('income.noRows')"
    />
    <div class="flex items-center gap-2.5 px-5 py-3 max-[760px]:px-3.5 max-[760px]:py-3">
      <Button
        sm
        icon="chev-d"
        data-testid="inc-more"
        @click="ledgerMonths += 6"
        >{{ t('income.moreMonths', { n: 6 }) }}</Button
      ><span class="text-12 text-ink-3">{{ t('income.shownMonths', { n: ledgerMonths }) }}</span>
    </div>
    <div
      class="tfoot flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-t-line px-5 py-3"
      data-testid="inc-total"
    >
      <span class="inline-flex flex-wrap items-baseline gap-x-3 gap-y-1 tabular-nums">
        <b
          >{{ t('income.totalOf', { month: monthName }) }}<HelpButton :text="t('income.footHint')"
        /></b>
        <span class="text-12 text-ink-3"
          >{{ t('income.colExpected') }} {{ fmtMoney(income.expected) }}</span
        >
        <b>{{ fmtMoney(income.total) }}</b>
        <b :class="diffInk(income.diff)">{{ signed(income.diff) }}</b>
        <span
          class="text-12 text-ink-3"
          data-testid="confirmed-n"
          >{{ t('income.confirmedN', { n: fig.confirmed, m: monthRows.length }) }}</span
        >
      </span>
      <span class="grow" />
      <Button
        sm
        icon="plus"
        @click="extraEdit = null"
        >{{ t('income.writeExtra') }}</Button
      >
    </div>
  </div>
</template>
