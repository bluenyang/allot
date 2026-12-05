<script setup lang="ts">
// 계산 보기 (spec 013 S-14, spec 019 S-12; 0.1.10 rebuild in the kit's large dialog, a port of the old 돈의 흐름 `viewBody`):
// how a computed amount is found — the formula, where it is set — and the go button: to the menu that sets it
// (생활 · 구독 · 저축 · 투자), or, for the left over and a 기타 target, the take-home dialog (`pay`).
import { computed } from 'vue'
import { useRouter } from 'vue-router'

import type { AllocationKind } from '../../data/types'
import { t } from '../../i18n'
import { groupAt, livingAt, monthMoney } from '../../lib/calc'
import { fmtMoney } from '../../lib/display'
import { store } from '../../lib/store'
import Button from '../ui/Button.vue'
import Dialog from '../ui/Dialog.vue'
import Note from '../ui/Note.vue'
import ResultBox from '../ui/ResultBox.vue'

const props = defineProps<{
  kind: AllocationKind | 'leftover'
  name: string
  amount: number
  ym: string
  /** the take-home the screen shows */ pay: number
}>()
const emit = defineEmits<{ close: []; pay: [] }>()

const MENUS: Partial<Record<AllocationKind, string>> = {
  living: '/living',
  subscriptions: '/spend/subs',
  saving: '/saving',
  invest: '/invest',
}
const body = computed(() => {
  const k = props.kind
  const m = monthMoney(store, props.ym, { pay: props.pay })
  const others = props.pay - m.dist.remainder
  if (k === 'living') {
    const items = livingAt(store.livingItems, store.phases, props.ym).rows
    const formula = items.length
      ? items.map((x) => `${x.item.name} ${fmtMoney(x.amount)}`).join(' + ')
      : t('payroll.fLivingNone')
    return { formula, where: t('payroll.whereLiving'), go: t('payroll.openLiving') }
  }
  if (k === 'saving' || k === 'invest') {
    const g = groupAt(
      k,
      store.accounts,
      store.phases,
      store.targets,
      store.settings,
      props.ym,
      store.monthAdjusts,
    )
    const menu = t(k === 'saving' ? 'payroll.menuSaving' : 'payroll.menuInvest')
    return {
      formula:
        g.mode === 'ratio'
          ? t('payroll.fGroupRatio', { total: fmtMoney(g.total) })
          : t('payroll.fGroupAmount', { menu, n: g.rows.length }),
      where: t('payroll.whereGroup', { menu }),
      go: t(k === 'saving' ? 'payroll.openSaving' : 'payroll.openInvest'),
    }
  }
  if (k === 'subscriptions') {
    const needed = monthMoney(store, props.ym).transfer.needed
    const unit = store.settings.subRound
    return {
      formula:
        unit > 1
          ? t('payroll.fSubs', { needed: fmtMoney(needed), unit: fmtMoney(unit) })
          : t('payroll.fSubsOff', { needed: fmtMoney(needed) }),
      where: t('payroll.whereSubs'),
      go: t('payroll.openSubs'),
    }
  }
  return {
    formula: t('payroll.fRest', { pay: fmtMoney(props.pay), others: fmtMoney(others) }),
    where: t('payroll.whereRest'),
    go: t('payroll.openPay'),
  }
})
const router = useRouter()
function go() {
  const to = props.kind === 'leftover' ? undefined : MENUS[props.kind]
  emit('close')
  if (to) void router.push(to)
  else emit('pay')
}
</script>

<template>
  <Dialog
    :title="t('payroll.calcTitle', { name })"
    :width="520"
    @close="emit('close')"
  >
    <ResultBox
      :label="t('payroll.calcLead')"
      :value="fmtMoney(amount)"
      :hint="body.formula"
      data-testid="calc-formula"
    />
    <Note>{{ body.where }}</Note>
    <template #foot>
      <span style="flex-grow: 1" />
      <Button
        sm
        kind="ghost"
        @click="emit('close')"
        >{{ t('common.close') }}</Button
      >
      <Button
        sm
        kind="pri"
        data-testid="calc-go"
        @click="go"
        >{{ body.go }}</Button
      >
    </template>
  </Dialog>
</template>
