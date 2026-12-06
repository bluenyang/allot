import type { Subscription } from '@allot/core/data/types'
import { computed, ref, watch, type Ref } from 'vue'

import { t } from '../../../i18n'
import { store } from '../../../lib/store'

// ---------- how it is paid (spec 018 S-8) ----------
// 없음 / 카드 / 계좌, then one of the user's cards or accounts. A saved card or account that is gone from the lists stays
// selected. Picking 카드 or 계좌 with nothing to pick, or without picking, saves 없음.
type PayKind = 'none' | 'card' | 'account'
const accName = (id: string | null | undefined) =>
  id ? (store.accounts.find((a) => a.id === id)?.name ?? null) : null
const keep = (opts: (readonly [string, string])[], cur: string) =>
  cur && !opts.some((o) => o[0] === cur) ? [...opts, [cur, cur] as const] : opts

export function useSubPay(edit: Ref<Subscription | null>) {
  const payKind = ref<PayKind>(
    edit.value?.cardId ? 'card' : edit.value?.accountId ? 'account' : 'none',
  )
  const payCard = ref(edit.value?.cardId ?? '')
  const payAcc = ref(edit.value?.accountId ?? '')
  const payKindOpts = computed(() =>
    (['none', 'card', 'account'] as const).map((id) => ({
      id: id as PayKind,
      label: t(`subscriptions.pay.${id}`),
    })),
  )
  const payCardOpts = computed(() =>
    keep(
      store.cards.map((c) => {
        const card = c.name + (c.last4 ? ` ${c.last4}` : '')
        const account = accName(c.accountId)
        return [
          c.id,
          account
            ? t('subscriptions.pay.cardOpt', { card, account })
            : t('subscriptions.pay.cardOptNone', { card }),
        ] as const
      }),
      payCard.value,
    ),
  )
  const payAccOpts = computed(() =>
    keep(
      store.accounts.map((a) => [a.id, a.name] as const),
      payAcc.value,
    ),
  )
  // moving to 카드 or 계좌 picks the first one, so the choice is never empty while there is something to choose
  watch(payKind, (k) => {
    if (k === 'card' && !payCard.value) payCard.value = store.cards[0]?.id ?? ''
    if (k === 'account' && !payAcc.value) payAcc.value = store.accounts[0]?.id ?? ''
  })
  const payHint = computed(() => {
    if (payKind.value === 'account')
      return t(
        store.accounts.length ? 'subscriptions.pay.hintAccount' : 'subscriptions.pay.noAccounts',
      )
    if (payKind.value === 'none') return t('subscriptions.pay.hintNone')
    if (!store.cards.length && !payCard.value) return t('subscriptions.pay.noCards')
    const c = store.cards.find((x) => x.id === payCard.value)
    return t(
      c && !accName(c.accountId)
        ? 'subscriptions.pay.hintCardNoAccount'
        : 'subscriptions.pay.hintCard',
    )
  })
  /** One of the two, or neither: both keys are always sent, so the server never keeps an old one next to the new one. */
  const applyTo = (s: Subscription) => {
    s.cardId = payKind.value === 'card' && payCard.value ? payCard.value : null
    s.accountId = payKind.value === 'account' && payAcc.value ? payAcc.value : null
  }
  return { payKind, payCard, payAcc, payKindOpts, payCardOpts, payAccOpts, payHint, applyTo }
}
