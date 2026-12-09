import { accountMonthIn, bankLine, unlinkedTargets } from '@allot/core/accounts'
import { monthMoney } from '@allot/core/calc'
import { accountKinds } from '@allot/core/money-flow'
import { computed } from 'vue'

import { t, type MessageKey } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { accName } from '../../../lib/flow-look'
import { accountDefault, knownIcon } from '../../../lib/icon-pick'
import { usageLabel } from '../../../lib/labels'
import { thisYm } from '../../../lib/month'
import { store } from '../../../lib/store'

// The rows of FlowSetup's 통장·카드 tab (spec 019 S-12): the accounts with this month's money in, and the cards.
export function useFlowAccounts() {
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
  return { accCols, accRows, accountOf, unlinked, cardCols, cardRows, cardOf }
}
