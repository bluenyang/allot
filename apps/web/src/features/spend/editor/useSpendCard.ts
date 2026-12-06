import { billingDayOf } from '@allot/core/calc'
import type { Card, PayBy } from '@allot/core/data/types'
import { computed, watch } from 'vue'

import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { store } from '../../../lib/store'
import type { SpendFields } from './useSpendFields'

/** The card (S-13) and the buffer (S-8): which card, its billing day, the options of the selects. */
export function useSpendCard(f: SpendFields) {
  const { how, payBy, cardId, isBuf } = f
  /** The optional card select is shown for a lump sum or an installment by card; a buffer use has its own, required one. */
  const cardShown = computed(
    () => payBy.value === 'card' && (how.value === 'lump' || how.value === 'installment'),
  )
  const card = computed(() =>
    payBy.value === 'card' && cardId.value
      ? (store.cards.find((c) => c.id === cardId.value) ?? null)
      : null,
  )
  const billingDay = computed(() => billingDayOf(card.value, store.settings))
  const cardName = (c: Card) => c.name + (c.last4 ? ` ${c.last4}` : '')
  const cardOpts = computed(() => {
    const opts: (readonly [string, string])[] = [
      ['', t('spending.ed.cardNone')],
      ...store.cards.map(
        (c) =>
          [
            c.id,
            t('spending.ed.cardOpt', { name: cardName(c), day: billingDayOf(c, store.settings) }),
          ] as const,
      ),
    ]
    // a stored card that is gone from the list stays the value (shown by its id) until another is picked
    if (cardId.value && !opts.some((o) => o[0] === cardId.value))
      opts.push([cardId.value, cardId.value])
    return opts
  })
  /** A buffer use needs a card with a paying account; each option names the account and its buffer. */
  const bufCards = computed(() =>
    store.cards.flatMap((c) => {
      const acc = c.accountId ? store.accounts.find((a) => a.id === c.accountId) : undefined
      return acc ? [{ card: c, acc }] : []
    }),
  )
  const bufOpts = computed(() => {
    const opts: (readonly [string, string])[] = [
      ['', t('spending.ed.bufPick')],
      ...bufCards.value.map(
        ({ card: c, acc }) =>
          [
            c.id,
            t('spending.ed.bufOpt', {
              card: cardName(c),
              account: acc.name,
              buffer: fmtMoney(acc.buffer ?? 0),
            }),
          ] as const,
      ),
    ]
    // a chosen card that has no paying account (any more) is shown by its name, not offered
    const cur = store.cards.find((c) => c.id === cardId.value)
    if (cur && !opts.some((o) => o[0] === cur.id))
      opts.push([cur.id, t('spending.ed.bufOptNone', { card: cardName(cur) })])
    return opts
  })
  const bufOff = computed(() => {
    const ok = new Set(bufCards.value.map((x) => x.card.id))
    return bufOpts.value.map((o) => o[0]).filter((k) => k === '' || !ok.has(k))
  })
  const bufAcc = computed(() =>
    isBuf.value ? (bufCards.value.find((x) => x.card.id === cardId.value)?.acc ?? null) : null,
  )
  // a payment that is not by card has no card (the server's rule): it goes when the user moves off the card
  watch(payBy, (p) => {
    if (p !== 'card') cardId.value = ''
  })
  const payOpts = computed(() =>
    (how.value === 'installment' ? (['card'] as const) : (['card', 'salary', 'subs'] as const)).map(
      (v) =>
        [
          v as PayBy,
          v === 'card'
            ? t('spending.ed.payCard', { day: billingDay.value })
            : t(`spending.ed.pay.${v}` as 'spending.ed.pay.salary'),
        ] as const,
    ),
  )

  return {
    cardShown,
    card,
    billingDay,
    cardOpts,
    bufCards,
    bufOpts,
    bufOff,
    bufAcc,
    payOpts,
  }
}
export type SpendCard = ReturnType<typeof useSpendCard>
