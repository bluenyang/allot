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
      :data-tfoot="phone ? undefined : ''"
      :class="
        phone
          ? 'flex items-center gap-2'
          : 'flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-b-line px-5 py-3 [border-top:0]'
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
          ? 'group/rcard flex flex-col gap-2.5 rounded-card border border-line bg-card px-3.5 py-3'
          : 'group/rgrow flex flex-wrap items-center gap-x-5 gap-y-2.5 border-t border-t-line px-5 py-3.5 max-[760px]:px-3.5 max-[760px]:py-3 [[data-tfoot]+&]:[border-top:0]'
      "
      :data-testid="g.id === null ? 'reg-salary' : `reg-${g.id}`"
      :data-rcard="phone ? '' : undefined"
      :data-rgrow="phone ? undefined : ''"
    >
      <span
        data-testid="nm"
        data-nm
        class="group/nm group-data-rcard/rcard:flex group-data-rcard/rcard:min-w-0 group-data-rcard/rcard:flex-col group-data-rcard/rcard:gap-0.5 group-data-rgrow/rgrow:flex group-data-rgrow/rgrow:min-w-0 group-data-rgrow/rgrow:[flex:1_1_220px] group-data-rgrow/rgrow:flex-col group-data-rgrow/rgrow:gap-0.5"
        ><b
          class="block max-w-full min-w-0 overflow-hidden text-ellipsis whitespace-nowrap group-data-nm/nm:group-data-rcard/rcard:text-15 group-data-nm/nm:group-data-rcard/rcard:font-semibold group-data-nm/nm:group-data-rcard/rcard:wrap-anywhere group-data-nm/nm:group-data-rcard/rcard:break-keep group-data-nm/nm:group-data-rgrow/rgrow:text-15 group-data-nm/nm:group-data-rgrow/rgrow:font-semibold group-data-nm/nm:group-data-rgrow/rgrow:wrap-anywhere group-data-nm/nm:group-data-rgrow/rgrow:break-keep"
          v-ell
          >{{ g.name }}</b
        ><small
          class="block max-w-full min-w-0 overflow-hidden text-ellipsis whitespace-nowrap group-data-nm/nm:group-data-rcard/rcard:text-12 group-data-nm/nm:group-data-rcard/rcard:text-ink-3 group-data-nm/nm:group-data-rgrow/rgrow:text-12 group-data-nm/nm:group-data-rgrow/rgrow:text-ink-3"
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
