<script setup lang="ts">
import { livingAt } from '@allot/core/calc'
import { computed } from 'vue'

import Card from '../../../../components/ui/Card.vue'
import Note from '../../../../components/ui/Note.vue'
import OpenLink from '../../../../components/ui/OpenLink.vue'
// 생활비 구성 (spec 013 S-2): this month's living items with their shares, read only (they are changed in 생활).
import { t } from '../../../../i18n'
import { fmtMoney } from '../../../../lib/display'
import { shareText } from '../../../../lib/format'
import { thisYm } from '../../../../lib/month'
import { store } from '../../../../lib/store'

const now = thisYm()
const livingNow = computed(() => livingAt(store.livingItems, store.phases, now))
const share = (v: number) =>
  livingNow.value.sum > 0 ? Math.round((v / livingNow.value.sum) * 100) : 0
</script>

<template>
  <Card
    :title="t('payroll.livingTitle')"
    :help="t('payroll.livingFoot')"
    data-testid="living-list"
  >
    <template #actions
      ><span class="flex flex-wrap items-center gap-2.5 gap-2.5!"
        ><b class="tabular-nums">{{ fmtMoney(livingNow.sum) }}</b
        ><OpenLink
          to="/living"
          :name="t('shell.pages.living')" /></span
    ></template>
    <div
      data-sec
      class="group/sec flex flex-col gap-2 border-b border-b-pale px-3.5 py-2.5 [border-bottom:0]!"
    >
      <Note v-if="!livingNow.rows.length">{{ t('payroll.livingEmpty') }}</Note>
      <div
        data-testid="field"
        v-for="l in livingNow.rows"
        :key="l.item.id"
        data-fld
        class="group/fld flex min-w-0 flex-col gap-1! gap-1.5"
      >
        <span class="flex flex-nowrap! flex-wrap items-center gap-2.5"
          ><span class="min-w-0 grow wrap-anywhere">{{ l.item.name }}</span
          ><span class="whitespace-nowrap tabular-nums"
            ><b>{{ fmtMoney(l.amount) }}</b> <small class="text-12 text-ink-3">{{
              shareText(l.amount, livingNow.sum)
            }}</small></span
          ></span
        >
        <span
          class="block h-1.5 overflow-hidden rounded-[3px] bg-pale"
          aria-hidden="true"
          ><i
            :class="'bg-brand'"
            class="block h-full rounded-[3px]"
            :style="{ width: `${share(l.amount)}%` }"
        /></span>
      </div>
    </div>
  </Card>
</template>
