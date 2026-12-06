<script setup lang="ts">
import type { Account, Card as CardRow } from '@allot/core/data/types'

import Button from '../../../../components/ui/Button.vue'
import Card from '../../../../components/ui/Card.vue'
import DataTable from '../../../../components/ui/DataTable.vue'
import Ell from '../../../../components/ui/Ell.vue'
import EmptyState from '../../../../components/ui/EmptyState.vue'
import IconTile from '../../../../components/ui/IconTile.vue'
import Note from '../../../../components/ui/Note.vue'
import Pill from '../../../../components/ui/Pill.vue'
import RowActions from '../../../../components/ui/RowActions.vue'
// 통장·카드 — the accounts (icon, name, 멈춤, bank line, role, money in / out, this month's money in, a visible 보기 and
// 고치기 per row; + 정기 이체, + 통장), the note of the targets with no account and 통장 연결, then the cards (name, last 4,
// paying account, billing day with the usage period, a pencil per row; + 카드). The dialogs are the page's (the emits).
import { t } from '../../../../i18n'
import { vEll } from '../../../../lib/ell'
import { useFlowAccounts } from '../useFlowAccounts'

const emit = defineEmits<{
  editAccount: [a: Account | null]
  viewAccount: [id: string]
  editCard: [c: CardRow | null]
  addTransfer: []
  link: []
}>()
const { accCols, accRows, accountOf, unlinked, cardCols, cardRows, cardOf } = useFlowAccounts()
</script>

<template>
  <Card
    :title="t('payroll.accounts')"
    data-testid="accounts-card"
  >
    <template #actions>
      <span class="flex flex-wrap items-center gap-2! gap-2.5">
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
      data-sec
      class="group/sec flex flex-col gap-2 border-b border-b-pale px-3.5 py-2.5 [border-bottom:0]!"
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
            class="flex flex-nowrap! flex-wrap items-center gap-2.5 gap-x-2.5! gap-y-1!"
          >
            <IconTile
              :icon="row.icon"
              tone="bal"
            />
            <span class="flex min-w-0 flex-col">
              <span class="flex flex-nowrap! flex-wrap items-center gap-2.5 gap-x-2! gap-y-1!"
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
          class="ml-2!"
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
      data-sec
      class="group/sec flex flex-col gap-2 border-b border-b-pale px-3.5 py-2.5 [border-bottom:0]!"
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
            class="flex flex-col"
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
