import { bankLine, targetsOf, transfersOf } from '@allot/core/accounts'
import {
  addYm,
  bufferGauge,
  goalMonth,
  needsHolidays,
  projectAccount,
  yearContribution,
  ymLabel,
  ymd,
} from '@allot/core/calc'
import type { AccountTransfer } from '@allot/core/data/types'
import { computed, ref, watch } from 'vue'

import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { offDays } from '../../../lib/holidays-lazy'
import { knownIcon, transferDefault } from '../../../lib/icon-pick'
import { thisYm } from '../../../lib/month'
import { localToday } from '../../../lib/now'
import { store } from '../../../lib/store'

// State of AccountSheet (spec 013 S-5…S-8, spec 019 S-8): the account, its balance records, its forecast and transfers.
export function useAccountSheet(props: { accountId: string }, emit: (e: 'close') => void) {
  const acc = computed(() => store.accounts.find((a) => a.id === props.accountId) ?? null)
  // The account went away (deleted elsewhere, or a reload without it): nothing to show.
  watch(acc, (a) => {
    if (!a) emit('close')
  })

  const todayStr = ymd(localToday())
  const now = thisYm()
  const balances = computed(() =>
    store.balances
      .filter((b) => b.accountId === props.accountId)
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)),
  )

  // Holidays for the day shift, from the month before the last record to after the forecast (a range of dates, by
  // calendar months; the months themselves are read with the store's own list).
  const off = computed<ReadonlySet<string>>(() => {
    if (!needsHolidays(store.settings, store.schedules)) return new Set()
    const first = balances.value[0]?.date.slice(0, 7) ?? now
    const from = first < now ? first : now
    return offDays(store.holidaySets, `${addYm(from, -2)}-01`, `${addYm(now, 14)}-01`) ?? new Set()
  })
  const rows = computed(() =>
    acc.value ? projectAccount(acc.value, store, off.value, now, 12) : null,
  )
  const goalYm = computed(() =>
    acc.value && acc.value.goal !== null && acc.value.goal !== undefined
      ? goalMonth(acc.value, store, off.value)
      : null,
  )
  // the yearly limit counts a calendar year on every month basis (spec 018 S-3)
  const year = Number(todayStr.slice(0, 4))
  const limit = computed(() => {
    const a = acc.value
    if (!a || a.annualLimit === null || a.annualLimit === undefined) return null
    const sum = yearContribution(a, store, off.value, year)
    const state: 'over' | 'near' | null =
      sum > a.annualLimit ? 'over' : sum >= a.annualLimit * 0.9 ? 'near' : null
    return { sum, limit: a.annualLimit, state }
  })
  const gauge = computed(() => (acc.value ? bufferGauge(acc.value, store, todayStr) : null))
  const receives = computed(() =>
    targetsOf(store.targets, props.accountId)
      .map((x) => x.name)
      .join(', '),
  )
  const sub = computed(() =>
    acc.value ? [bankLine(acc.value), acc.value.role].filter(Boolean).join(' · ') : '',
  )

  // ---------- regular transfers (spec 019 S-8) ----------
  /** an existing transfer opened from this sheet (a new one is the page's editor: `addTransfer`) */
  const xfer = ref<AccountTransfer | null>(null)
  const nameOf = (id: string) => store.accounts.find((a) => a.id === id)?.name ?? ''
  const xfers = computed(() =>
    transfersOf(store.transfers, props.accountId).map((x) => {
      const out = x.fromAccountId === props.accountId
      const line = out
        ? t('transfers.lineOut', { to: nameOf(x.toAccountId), day: x.day })
        : t('transfers.lineIn', { from: nameOf(x.fromAccountId), day: x.day })
      const stop = x.stopYm ? t('transfers.until', { ym: ymLabel(x.stopYm) }) : ''
      return {
        x,
        out,
        icon:
          knownIcon(x.icon) ?? transferDefault(store.accounts.find((a) => a.id === x.toAccountId)),
        sub: [out ? t('transfers.out') : t('transfers.in'), line, stop].filter(Boolean).join(' · '),
        amount: `${out ? '−' : '+'}${fmtMoney(x.amount)}`,
      }
    }),
  )

  const balCols = computed(() => [
    { key: 'date' as const, label: t('accounts.detail.colDate') },
    { key: 'amount' as const, label: t('accounts.detail.colAmount'), right: true, strong: true },
    { key: 'deposit' as const, label: t('accounts.balance.deposit'), right: true },
    { key: 'note' as const, label: t('accounts.detail.colMemo') },
    { key: 'id' as const, label: t('accounts.colAction') },
  ])
  const balRows = computed(() =>
    balances.value.map((b) => ({
      id: b.id,
      date: b.date,
      amount: fmtMoney(b.amount),
      deposit: b.deposit ? fmtMoney(b.deposit) : '—',
      note: b.note ?? '',
    })),
  )
  return {
    acc,
    todayStr,
    balances,
    rows,
    goalYm,
    year,
    limit,
    gauge,
    receives,
    sub,
    xfer,
    xfers,
    balCols,
    balRows,
  }
}
