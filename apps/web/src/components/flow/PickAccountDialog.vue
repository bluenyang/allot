<script setup lang="ts">
import { flowAt } from '@allot/core/calc'
// 통장 고르기 for one target (canvas NextFlowLink; spec 019 S-30, S-34): AccountPickDialog with the target's rules. The
// account the salary comes into is shown, not chosen, with why (S-30); '연결 안 함' is shown, not chosen, with why (S-34: a
// target needs an account). Saving writes the target with the account picked. The amount in the line is the target's in
// the month `ym` (this month when not given), as the map shows it.
import { computed } from 'vue'

import { t } from '../../i18n'
import { fmtMoney } from '../../lib/display'
import { thisYm } from '../../lib/month'
import { saveItem, store } from '../../lib/store'
import AccountPickDialog from './AccountPickDialog.vue'

const props = defineProps<{
  targetId: string
  /** the month whose amount the line names; this month when left out */ ym?: string
}>()
const emit = defineEmits<{ close: []; newAccount: [] }>()

const target = computed(() => store.targets.find((x) => x.id === props.targetId) ?? null)
const payAcc = computed(() =>
  store.accounts.some((a) => a.id === store.settings.payAccountId)
    ? store.settings.payAccountId!
    : null,
)
const amount = computed(
  () =>
    flowAt(store, props.ym ?? thisYm()).nodes.find((n) => n.targetId === props.targetId)?.amount ??
    0,
)
const off = computed(() => (payAcc.value ? { [payAcc.value]: t('flow.link.isPay') } : {}))
async function save(id: string) {
  const tg = target.value
  if (tg) await saveItem('targets', { ...tg, accountId: id })
}
</script>

<template>
  <AccountPickDialog
    v-if="target"
    :title="t('flow.link.title', { name: target.name })"
    :hint="t('flow.link.desc', { amount: fmtMoney(amount) })"
    :current="target.accountId ?? null"
    :off="off"
    :none="{ label: t('flow.link.none'), why: t('flow.link.noneOff') }"
    :save="save"
    @close="emit('close')"
    @new-account="emit('newAccount')"
  />
</template>
