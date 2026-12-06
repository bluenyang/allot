<script setup lang="ts">
import Icon from '../../../../components/ui/Icon.vue'
import MonthPicker from '../../../../components/ui/MonthPicker.vue'
import { t } from '../../../../i18n'
import { fmtMoney } from '../../../../lib/display'
import { thisYm } from '../../../../lib/month'
import { signed, toneOf } from '../subsRow'
import { planAmt, type SubsPreviewState } from '../useSubsViews'

const props = defineProps<{ preview: SubsPreviewState }>()
const { from, to, cmp, previewNote } = props.preview
</script>

<template>
  <div
    data-ltool
    class="group/ltool flex flex-wrap items-center gap-2 border-b border-b-pale bg-panel px-5 py-2.5 max-[760px]:pr-3.5 max-[760px]:pl-3.5"
  >
    <span class="text-12 text-ink-3">{{ t('subscriptions.compareMonth') }}</span
    ><MonthPicker
      v-model="from"
      :now="thisYm()"
      sm
      :group="t('subscriptions.compareMonth')"
    />
    <Icon
      name="next"
      :size="16"
    />
    <span class="text-12 text-ink-3">{{ t('subscriptions.afterMonth') }}</span
    ><MonthPicker
      v-model="to"
      :now="thisYm()"
      sm
      :group="t('subscriptions.afterMonth')"
    />
  </div>
  <div class="relative overflow-x-auto">
    <table
      data-testid="sptbl"
      class="tbl sptbl w-full border-collapse text-14"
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
            class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
            scope="col"
          >
            {{ from.replace('-', '.') }}
          </th>
          <th
            class="border-b border-b-line px-3.5 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
            scope="col"
          >
            {{ to.replace('-', '.') }}
          </th>
          <th
            scope="col"
            class="r border-b border-b-line px-3.5 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5"
          >
            {{ t('subscriptions.monthlyDiff') }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="r in cmp.changed"
          :key="r.id"
        >
          <td class="border-b border-b-pale px-3.5 py-2.5 align-middle first:pl-5 last:pr-5">
            <b>{{ r.name }}</b>
          </td>
          <td class="border-b border-b-pale px-3.5 py-2.5 align-middle first:pl-5 last:pr-5">
            {{ planAmt(r.before) }}
          </td>
          <td class="border-b border-b-pale px-3.5 py-2.5 align-middle first:pl-5 last:pr-5">
            {{ planAmt(r.after) }}
          </td>
          <td
            :class="toneOf(r.diff)"
            class="r border-b border-b-pale px-3.5 py-2.5 text-right align-middle tabular-nums first:pl-5 last:pr-5"
          >
            {{ signed(r.diff) }}
          </td>
        </tr>
        <tr v-if="cmp.rest > 0 || !cmp.changed.length">
          <td class="border-b border-b-pale px-3.5 py-2.5 align-middle first:pl-5 last:pr-5">
            {{
              cmp.changed.length
                ? t('subscriptions.restN', { n: cmp.rest })
                : t('subscriptions.sameAsPrev')
            }}
          </td>
          <td
            class="border-b border-b-pale px-3.5 py-2.5 align-middle text-12 text-ink-3 first:pl-5 last:pr-5"
          >
            {{ t('subscriptions.noChange') }}
          </td>
          <td
            class="border-b border-b-pale px-3.5 py-2.5 align-middle text-12 text-ink-3 first:pl-5 last:pr-5"
          >
            {{ t('subscriptions.noChange') }}
          </td>
          <td
            class="r border-b border-b-pale px-3.5 py-2.5 text-right align-middle text-12 text-ink-3 tabular-nums first:pl-5 last:pr-5"
          >
            {{ fmtMoney(0) }}
          </td>
        </tr>
        <tr class="font-bold">
          <td class="border-b border-b-pale px-3.5 py-2.5 align-middle first:pl-5 last:pr-5">
            {{ t('subscriptions.sum') }}
          </td>
          <td
            class="border-b border-b-pale px-3.5 py-2.5 align-middle tabular-nums first:pl-5 last:pr-5"
          >
            {{ fmtMoney(cmp.sa) }}
          </td>
          <td
            class="border-b border-b-pale px-3.5 py-2.5 align-middle tabular-nums first:pl-5 last:pr-5"
          >
            {{ fmtMoney(cmp.sb) }}
          </td>
          <td
            class="r border-b border-b-pale px-3.5 py-2.5 text-right align-middle tabular-nums first:pl-5 last:pr-5"
            :class="toneOf(cmp.sb - cmp.sa)"
          >
            {{ signed(Math.round(cmp.sb) - Math.round(cmp.sa)) }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
  <p
    data-testid="spfoot"
    class="m-0 border-t border-t-line bg-soft px-5 py-3 text-12 text-ink-3 max-[760px]:pr-3.5 max-[760px]:pl-3.5"
  >
    {{ previewNote }}
  </p>
</template>
