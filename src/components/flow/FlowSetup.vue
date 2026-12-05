<script lang="ts">
import { ref } from 'vue'
// The open tab under the map, outside the page (as src/lib/income-tab.ts): the shell makes the kept pages again when the
// month basis moves (a saved usage-start day of the basis card, spec 018 A-6/A-24), and the tab stays where the user was.
export type FlowTab = 'accounts' | 'living' | 'settings'
export const FLOW_TABS: readonly FlowTab[] = ['accounts', 'living', 'settings']
export const flowTab = ref<FlowTab>('accounts')
</script>

<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRoute } from 'vue-router'

import type { Account, Card as CardRow, Settings } from '../../data/types'
import { t, type MessageKey } from '../../i18n'
import { accountMonthIn, bankLine, unlinkedTargets } from '../../lib/accounts'
import { livingAt, monthMoney } from '../../lib/calc'
import { fmtMoney } from '../../lib/display'
import { vEll } from '../../lib/ell'
import { accName } from '../../lib/flow-look'
import { shareText } from '../../lib/format'
import { accountDefault, knownIcon } from '../../lib/icon-pick'
import { usageLabel } from '../../lib/labels'
import { accountKinds } from '../../lib/money-flow'
import { thisYm } from '../../lib/month'
import { saveSettings, store } from '../../lib/store'
import Button from '../ui/Button.vue'
import Card from '../ui/Card.vue'
import DataTable from '../ui/DataTable.vue'
import Dropdown from '../ui/Dropdown.vue'
import Ell from '../ui/Ell.vue'
import EmptyState from '../ui/EmptyState.vue'
import Field from '../ui/Field.vue'
import IconTile from '../ui/IconTile.vue'
import MoneyInput from '../ui/MoneyInput.vue'
import Note from '../ui/Note.vue'
import OpenLink from '../ui/OpenLink.vue'
import Pill from '../ui/Pill.vue'
// 자금 흐름's tabs under the map (spec 019 S-12; 0.1.10 rebuild, kit parts only): what the map has no place for.
// 통장·카드 — the accounts (icon, name, 멈춤, bank line, role, money in / out, this month's money in, a visible 보기 and
// 고치기 per row; + 정기 이체, + 통장), the note of the targets with no account and 통장 연결, then the cards (name, last 4,
// paying account, billing day with the usage period, a pencil per row; + 카드). 생활비 구성 — this month's living items with
// their shares, read only (they are changed in 생활). 분배 설정 — net pay, the round unit of the subscription transfer (the
// stored unit is always an option), the account the salary comes into (in the hint's place: the targets it would unlink),
// 저장 / 되돌리기, and the note that sends to 설정 › 일반. Every change goes to the API (saveSettings); the dialogs are the
// page's (the emits). The tab: `?tab=accounts|living|settings` on /flow wins; else the one kept in `flowTab`.
import RowActions from '../ui/RowActions.vue'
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

// ---------- the tab ----------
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

// ---------- 통장·카드 ----------
const now = thisYm()
const nowDist = computed(() => monthMoney(store, now).dist)
const accCols = computed(() => [
  { key: 'name' as const, label: t('payroll.account'), fill: true },
  { key: 'use' as const, label: t('accounts.editor.use') },
  { key: 'inflow' as const, label: t('payroll.inflow') },
  { key: 'outflow' as const, label: t('payroll.outflow') },
  { key: 'month' as const, label: t('accounts.colMonth'), right: true, strong: true },
  { key: 'id' as const, label: t('accounts.colAction'), right: true, act: true },
])
const accRows = computed(() =>
  store.accounts.map((a) => {
    const m = accountMonthIn(a, store, now, nowDist.value)
    return {
      id: a.id,
      name: a.name,
      use: t(`mf.kind.${kinds.value[a.id] ?? 'other'}` as MessageKey),
      role: a.role,
      inflow: a.inflow,
      outflow: a.outflow,
      month: m ? fmtMoney(m) : '—',
      bank: bankLine(a),
      stopped: !!a.stopFrom,
      icon: knownIcon(a.icon) ?? accountDefault(a),
    }
  }),
)
const accountOf = (id: string) => store.accounts.find((a) => a.id === id) ?? null
const kinds = computed(() => accountKinds(store))
const unlinked = computed(() => unlinkedTargets(store.targets, store.accounts))

const cardCols = computed(() => [
  { key: 'name' as const, label: t('accounts.cards.colName'), strong: true, fill: true },
  { key: 'last4' as const, label: t('accounts.cards.colLast4') },
  { key: 'account' as const, label: t('accounts.cards.colAccount') },
  { key: 'day' as const, label: t('accounts.cards.colDay') },
  { key: 'id' as const, label: t('accounts.colAction'), right: true, act: true },
])
const cardRows = computed(() =>
  store.cards.map((c) => {
    const acc = c.accountId && accName(c.accountId) !== '—' ? accName(c.accountId) : ''
    return {
      id: c.id,
      name: c.name,
      last4: c.last4,
      account: acc || t('accounts.cards.noAccount'),
      hasAccount: !!acc,
      day: c.billingDay
        ? t('accounts.cards.dayOf', { n: c.billingDay })
        : t('accounts.cards.daySettings', { n: store.settings.billingDay }),
      ownDay: !!c.billingDay,
      usage: c.usageFrom ? usageLabel(c.usageFrom) : '',
    }
  }),
)
const cardOf = (id: string) => store.cards.find((c) => c.id === id) ?? null

// ---------- 생활비 구성 (spec 013 S-2): this month's living items, read only ----------
const livingNow = computed(() => livingAt(store.livingItems, store.phases, now))
const share = (v: number) =>
  livingNow.value.sum > 0 ? Math.round((v / livingNow.value.sum) * 100) : 0

// ---------- 분배 설정: edited as a copy and saved with a button ----------
const set = ref<Settings>({ ...store.settings })
const setMsg = ref('')
watch(
  () => store.settings,
  (s) => {
    set.value = { ...s }
  },
)
function resetSettings() {
  set.value = { ...store.settings }
  setMsg.value = ''
}
async function submitSettings() {
  try {
    await saveSettings(set.value)
    set.value = { ...store.settings }
    setMsg.value = t('settings.general.saved')
  } catch (e) {
    setMsg.value = (e as Error).message
  }
}
const netPay = computed({
  get: () => (typeof set.value.netPay === 'number' ? set.value.netPay : null),
  set: (v: number | null) => {
    set.value.netPay = v as number
  },
})
// 월급 받는 통장 (spec 019 S-10): '' is none (null), the unnamed pay account as before
const payAccount = computed({
  get: () => set.value.payAccountId ?? '',
  set: (v: string) => {
    set.value.payAccountId = v || null
  },
})
const payAccountOpts = computed(() => [
  ['', t('payroll.payAccountNone')] as const,
  ...store.accounts.map((a) => [a.id, a.name] as const),
])
/** S-30: the targets the chosen pay account would unlink when saved (the server does it in the same change set) — said before saving */
const payUnlinks = computed(() =>
  set.value.payAccountId
    ? store.targets.filter((x) => x.accountId === set.value.payAccountId).map((x) => x.name)
    : [],
)
const ROUND_STD = [10_000, 50_000, 100_000]
// The stored unit is always an option, also when it is not one of the usual ones (20,000 or 1,000, say).
const roundOpts = computed(() => {
  const cur = store.settings.subRound
  const vals = [...ROUND_STD]
  if (cur !== 1 && !vals.includes(cur)) vals.push(cur)
  vals.sort((a, b) => a - b)
  return [
    ...vals.map((v) => [String(v), fmtMoney(v)] as const),
    ['1', t('payroll.roundOff')] as const,
  ]
})
const round = computed({
  get: () => String(set.value.subRound),
  set: (v: string) => {
    set.value.subRound = Number(v)
  },
})
</script>

<template>
  <div
    class="fld flex min-w-0 flex-col gap-1.5"
    style="gap: 12px"
    data-testid="flow-setup"
  >
    <Tabs
      v-model="flowTab"
      :items="tabs"
      :label="t('flow.tabs.label')"
    />

    <template v-if="flowTab === 'accounts'">
      <Card
        :title="t('payroll.accounts')"
        data-testid="accounts-card"
      >
        <template #actions>
          <span
            class="hrow flex flex-wrap items-center gap-2.5"
            style="gap: 8px"
          >
            <Button
              sm
              icon="plus"
              data-testid="add-transfer"
              @click="emit('addTransfer')"
              >{{ t('transfers.add') }}</Button
            >
            <Button
              sm
              icon="plus"
              data-testid="setup-add-account"
              @click="emit('editAccount', null)"
              >{{ t('fa.setup.addAccount') }}</Button
            >
          </span>
        </template>
        <div
          class="sec flex flex-col gap-2 border-b border-b-pale px-3.5 py-2.5"
          style="border-bottom: 0"
        >
          <DataTable
            v-if="accRows.length"
            :columns="accCols"
            :rows="accRows"
            row-key="id"
            cards
            data-testid="accounts-table"
          >
            <template #cell="{ row, col }">
              <span
                v-if="col === 'name'"
                class="hrow flex flex-wrap items-center gap-2.5"
                style="gap: 4px 10px; flex-wrap: nowrap"
              >
                <IconTile
                  :icon="row.icon"
                  tone="bal"
                />
                <span style="min-width: 0; display: flex; flex-direction: column">
                  <span
                    class="hrow flex flex-wrap items-center gap-2.5"
                    style="gap: 4px 8px; flex-wrap: nowrap"
                    ><b
                      class="block max-w-full min-w-0 overflow-hidden text-ellipsis whitespace-nowrap"
                      v-ell
                      >{{ row.name }}</b
                    ><Pill
                      v-if="row.stopped"
                      tone="none"
                      >{{ t('accounts.stopped') }}</Pill
                    ></span
                  >
                  <small
                    v-if="row.bank || row.role"
                    v-ell
                    class="block max-w-full min-w-0 overflow-hidden text-12 text-ellipsis whitespace-nowrap text-ink-3 tabular-nums"
                    >{{ [row.bank, row.role].filter(Boolean).join(' · ') }}</small
                  >
                </span>
              </span>
              <Pill
                v-else-if="col === 'use'"
                tone="none"
                :data-testid="`use-${row.id}`"
                >{{ row.use }}</Pill
              >
              <RowActions
                v-else-if="col === 'id'"
                :slots="2"
                :items="[
                  {
                    icon: 'chev-r',
                    label: t('fa.viewOf', { name: row.name }),
                    tip: t('fa.view'),
                    testid: `view-${row.id}`,
                    onClick: () => emit('viewAccount', row.id),
                  },
                  {
                    icon: 'pencil',
                    label: t('fa.editOf', { name: row.name }),
                    tip: t('fa.edit'),
                    testid: `edit-${row.id}`,
                    onClick: () => emit('editAccount', accountOf(row.id)),
                  },
                ]"
              />
              <template v-else>{{ row[col] }}</template>
            </template>
          </DataTable>
          <EmptyState
            v-else
            :title="t('payroll.noAccounts')"
          />
          <Note
            v-if="unlinked.length"
            data-testid="unlinked-targets"
          >
            {{
              t('accounts.unlinked', {
                n: unlinked.length,
                names: unlinked.map((x) => x.name).join(', '),
              })
            }}
            <Button
              sm
              style="margin-left: 8px"
              data-testid="open-link"
              @click="emit('link')"
              >{{ t('accounts.linkBtn') }}</Button
            >
          </Note>
        </div>
      </Card>

      <Card
        :title="t('accounts.cards.title')"
        data-testid="cards-table"
      >
        <template #actions
          ><Button
            sm
            icon="plus"
            data-testid="add-card"
            @click="emit('editCard', null)"
            >{{ t('fa.setup.addCard') }}</Button
          ></template
        >
        <div
          class="sec flex flex-col gap-2 border-b border-b-pale px-3.5 py-2.5"
          style="border-bottom: 0"
        >
          <DataTable
            v-if="cardRows.length"
            :columns="cardCols"
            :rows="cardRows"
            row-key="id"
            cards
          >
            <template #cell="{ row, col }">
              <RowActions
                v-if="col === 'id'"
                :slots="2"
                :items="[
                  {
                    icon: 'pencil',
                    label: t('fa.editOf', { name: row.name }),
                    tip: t('fa.edit'),
                    onClick: () => emit('editCard', cardOf(row.id)),
                  },
                ]"
              />
              <Ell
                v-else-if="col === 'name'"
                :text="String(row.name)"
              />
              <span
                v-else-if="col === 'account'"
                :class="{ 'text-12 text-ink-3': !row.hasAccount }"
                >{{ row.account }}</span
              >
              <span
                v-else-if="col === 'day'"
                style="display: flex; flex-direction: column"
              >
                <span :class="{ 'text-12 text-ink-3': !row.ownDay }">{{ row.day }}</span
                ><small
                  v-if="row.usage"
                  class="text-12 text-ink-3"
                  data-testid="card-usage"
                  >{{ row.usage }}</small
                >
              </span>
              <span
                v-else-if="col === 'last4'"
                class="tabular-nums"
                >{{ row.last4 }}</span
              >
              <template v-else>{{ row[col] }}</template>
            </template>
          </DataTable>
          <EmptyState
            v-else
            :title="t('accounts.cards.empty')"
          />
        </div>
      </Card>
    </template>

    <Card
      v-else-if="flowTab === 'living'"
      :title="t('payroll.livingTitle')"
      :help="t('payroll.livingFoot')"
      data-testid="living-list"
    >
      <template #actions
        ><span
          class="hrow flex flex-wrap items-center gap-2.5"
          style="gap: 10px"
          ><b class="tabular-nums">{{ fmtMoney(livingNow.sum) }}</b
          ><OpenLink
            to="/living"
            :name="t('shell.pages.living')" /></span
      ></template>
      <div
        class="sec flex flex-col gap-2 border-b border-b-pale px-3.5 py-2.5"
        style="border-bottom: 0"
      >
        <Note v-if="!livingNow.rows.length">{{ t('payroll.livingEmpty') }}</Note>
        <div
          v-for="l in livingNow.rows"
          :key="l.item.id"
          class="fld flex min-w-0 flex-col gap-1.5"
          style="gap: 4px"
        >
          <span
            class="hrow flex flex-wrap items-center gap-2.5"
            style="flex-wrap: nowrap"
            ><span style="flex-grow: 1; min-width: 0; overflow-wrap: anywhere">{{
              l.item.name
            }}</span
            ><span
              class="tabular-nums"
              style="white-space: nowrap"
              ><b>{{ fmtMoney(l.amount) }}</b> <small class="text-12 text-ink-3">{{
                shareText(l.amount, livingNow.sum)
              }}</small></span
            ></span
          >
          <span
            class="prog block h-1.5 overflow-hidden rounded-[3px] bg-pale"
            aria-hidden="true"
            ><i
              class="block h-full rounded-[3px]"
              :style="{ width: `${share(l.amount)}%`, background: 'var(--brand)' }"
          /></span>
        </div>
      </div>
    </Card>

    <Card
      v-else
      :title="t('payroll.settings')"
      :help="t('payroll.settingsNote')"
      data-testid="pay-settings"
    >
      <template #actions
        ><OpenLink
          to="/settings/general"
          :name="t('shell.pages.settings')"
      /></template>
      <div
        class="sec flex flex-col gap-2 border-b border-b-pale px-3.5 py-2.5"
        style="border-bottom: 0; gap: 16px"
      >
        <Field
          v-slot="{ id }"
          :label="t('payroll.netPay')"
          :hint="t('payroll.netPayHint')"
          ><MoneyInput
            :id="id"
            v-model="netPay"
            data-testid="st-pay"
        /></Field>
        <Field
          v-slot="{ id, lid }"
          :label="t('payroll.subRound')"
          :hint="t('payroll.subRoundHint')"
          as-button
        >
          <Dropdown
            :id="id"
            v-model="round"
            :options="roundOpts"
            :title="t('payroll.subRound')"
            full
            :labelledby="lid"
            data-testid="st-round"
          />
        </Field>
        <!-- S-30: the targets it would unlink go in the hint's place, so nothing below moves more than a line -->
        <Field
          v-slot="{ id, lid }"
          :label="t('payroll.payAccount')"
          as-button
          :hint="
            payUnlinks.length
              ? t('payroll.payAccountUnlinks', {
                  names: payUnlinks.map((n) => `'${n}'`).join(', '),
                })
              : t('payroll.payAccountHint')
          "
          :hint-tone="payUnlinks.length ? 'var(--warn-ink)' : undefined"
        >
          <Dropdown
            :id="id"
            v-model="payAccount"
            :options="payAccountOpts"
            :title="t('payroll.payAccount')"
            full
            :labelledby="lid"
            data-testid="st-payacc"
          />
        </Field>
      </div>
      <div
        class="foot flex items-center gap-2 rounded-[0_0_var(--r-card)_var(--r-card)] bg-hover px-4 py-3"
      >
        <span
          class="text-12 text-ink-3"
          role="status"
          style="flex-grow: 1; min-width: 0"
          data-testid="settings-msg"
          >{{ setMsg }}</span
        >
        <Button
          sm
          @click="resetSettings"
          >{{ t('payroll.resetSettings') }}</Button
        >
        <Button
          sm
          kind="pri"
          data-testid="save-settings"
          @click="submitSettings"
          >{{ t('payroll.saveSettings') }}</Button
        >
      </div>
    </Card>
  </div>
</template>
