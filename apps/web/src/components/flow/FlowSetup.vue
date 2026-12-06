<script lang="ts">
import { ref } from 'vue'
// The open tab under the map, outside the page (as src/lib/income-tab.ts): the shell makes the kept pages again when the
// month basis moves (a saved usage-start day of the basis card, spec 018 A-6/A-24), and the tab stays where the user was.
export type FlowTab = 'accounts' | 'living' | 'settings'
export const FLOW_TABS: readonly FlowTab[] = ['accounts', 'living', 'settings']
export const flowTab = ref<FlowTab>('accounts')
</script>

<script setup lang="ts">
import type { Account, Card as CardRow } from '@allot/core/data/types'
import { computed, watch } from 'vue'
import { useRoute } from 'vue-router'

// 자금 흐름's tabs under the map (spec 019 S-12; 0.1.10 rebuild, kit parts only): what the map has no place for.
// 통장·카드 (FlowAccountsTab), 생활비 구성 (FlowLivingCard), 분배 설정 (FlowSettingsCard). Every change goes to the API
// (saveSettings); the dialogs are the page's (the emits). The tab: `?tab=accounts|living|settings` on /flow wins; else
// the one kept in `flowTab`.
import FlowAccountsTab from '../../features/flow/dialogs/components/FlowAccountsTab.vue'
import FlowLivingCard from '../../features/flow/dialogs/components/FlowLivingCard.vue'
import FlowSettingsCard from '../../features/flow/dialogs/components/FlowSettingsCard.vue'
import { t } from '../../i18n'
import Tabs from '../ui/Tabs.vue'

/** `ym`: the month the map shows (the 이번 달 column and 생활비 구성 stay on this month, as before) */
defineProps<{ ym: string }>()
const emit = defineEmits<{
  editAccount: [a: Account | null]
  viewAccount: [id: string]
  editCard: [c: CardRow | null]
  addTransfer: []
  link: []
}>()

const route = useRoute()
function tabFromQuery() {
  if (route.path !== '/flow') return // a KeepAlive page also sees the routes of other pages
  const q = route.query.tab
  const id = Array.isArray(q) ? q[0] : q
  if (typeof id === 'string' && (FLOW_TABS as readonly string[]).includes(id))
    flowTab.value = id as FlowTab
}
tabFromQuery()
watch(() => [route.path, route.query.tab], tabFromQuery)
const tabs = computed(() => FLOW_TABS.map((id) => ({ id, label: t(`flow.tabs.${id}`) })))
</script>

<template>
  <div
    data-fld
    class="group/fld flex min-w-0 flex-col gap-1.5 gap-3!"
    data-testid="flow-setup"
  >
    <Tabs
      v-model="flowTab"
      :items="tabs"
      :label="t('flow.tabs.label')"
    />

    <FlowAccountsTab
      v-if="flowTab === 'accounts'"
      @edit-account="emit('editAccount', $event)"
      @view-account="emit('viewAccount', $event)"
      @edit-card="emit('editCard', $event)"
      @add-transfer="emit('addTransfer')"
      @link="emit('link')"
    />
    <FlowLivingCard v-else-if="flowTab === 'living'" />
    <FlowSettingsCard v-else />
  </div>
</template>
