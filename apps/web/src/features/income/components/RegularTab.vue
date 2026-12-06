<script setup lang="ts">
import { toRefs } from 'vue'

import Button from '../../../components/ui/Button.vue'
import Ell from '../../../components/ui/Ell.vue'
import RowActions from '../../../components/ui/RowActions.vue'
import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { vEll } from '../../../lib/ell'
import { accountName } from '../format'
import type { IncomeCtx } from '../useIncomePage'

const props = defineProps<{ ctx: IncomeCtx }>()
const { phone, regular, openRow, editRegular, incEdit } = toRefs(props.ctx)
</script>

<template>
  <div
    data-testid="income-regular"
    :class="phone ? 'flex flex-col gap-2.5' : ''"
  >
    <div
      :class="
        phone
          ? 'flex items-center gap-2'
          : 'tfoot top flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-b-line px-5 py-3 [border-top:0]'
      "
    >
      <b>{{ t('income.regularTitle') }}</b><span class="grow" />
      <Button
        sm
        icon="plus"
        @click="incEdit = null"
        >{{ t('income.regularAdd') }}</Button
      >
    </div>
    <div
      v-for="g in regular"
      :key="g.id ?? 'salary'"
      :class="
        phone
          ? 'rcard flex flex-col gap-2.5 rounded-card border border-line bg-card px-3.5 py-3'
          : 'rgrow flex flex-wrap items-center gap-x-5 gap-y-2.5 border-t border-t-line px-5 py-3.5 max-[760px]:px-3.5 max-[760px]:py-3 [.tfoot.top+&]:[border-top:0]'
      "
      :data-testid="g.id === null ? 'reg-salary' : `reg-${g.id}`"
    >
      <span
        data-testid="nm"
        class="nm [.rcard_&]:flex [.rcard_&]:min-w-0 [.rcard_&]:flex-col [.rcard_&]:gap-0.5 [.rgrow_&]:flex [.rgrow_&]:min-w-0 [.rgrow_&]:[flex:1_1_220px] [.rgrow_&]:flex-col [.rgrow_&]:gap-0.5"
        ><b
          class="block max-w-full min-w-0 overflow-hidden text-ellipsis whitespace-nowrap [.rcard_.nm_&]:text-15 [.rcard_.nm_&]:font-semibold [.rcard_.nm_&]:wrap-anywhere [.rcard_.nm_&]:break-keep [.rgrow_.nm_&]:text-15 [.rgrow_.nm_&]:font-semibold [.rgrow_.nm_&]:wrap-anywhere [.rgrow_.nm_&]:break-keep"
          v-ell
          >{{ g.name }}</b
        ><small
          class="block max-w-full min-w-0 overflow-hidden text-ellipsis whitespace-nowrap [.rcard_.nm_&]:text-12 [.rcard_.nm_&]:text-ink-3 [.rgrow_.nm_&]:text-12 [.rgrow_.nm_&]:text-ink-3"
          v-ell
          >{{ g.rule
          }}<template v-if="phone && accountName(g.accountId)">
            · {{ accountName(g.accountId) }}</template
          ></small
        ></span
      >
      <span
        v-if="!phone"
        class="[flex:1_1_140px] text-12 text-ink-3"
        ><Ell :text="accountName(g.accountId) || '—'"
      /></span>
      <b class="text-15 font-semibold whitespace-nowrap text-income-ink tabular-nums">{{
        fmtMoney(g.amount)
      }}</b>
      <RowActions
        :slots="2"
        :items="[
          g.row?.open
            ? {
                icon: 'receipt',
                label: t('actual.writeName', { name: g.name }),
                tip: t('income.writeActual'),
                kind: 'pri',
                onClick: () => openRow(g.row!),
              }
            : g.row
              ? {
                  icon: 'receipt',
                  label: t('actual.fixName', { name: g.name }),
                  tip: t('actual.fix'),
                  onClick: () => openRow(g.row!),
                }
              : null,
          {
            icon: 'pencil',
            label: t('income.fixName', { name: g.name }),
            tip: t('kit.edit'),
            onClick: () => editRegular(g.id),
          },
        ]"
      />
    </div>
  </div>
</template>
