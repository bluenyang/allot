// moneyFlow, step 3 (R-3): the outgo boxes and how an item is put in one. Moved verbatim out of `moneyFlow`.
import type { OutgoCard, OutgoItemType } from '../data/types.ts'
import { outgoCardSource } from '../distribution/outgo-source.ts'
import type { MfBuild } from './mf-build.ts'
import type { MfItem, MfOutgo } from './money-flow-types.ts'

/** The outgo cards being built and the helpers that fill them. */
export function makeBoxes(bld: MfBuild) {
  const { state, payId, onPay, card } = bld
  const outgo: MfOutgo[] = []
  const outgoById = new Map<string, MfOutgo>()
  /** where each item is counted: `${type}:${id}` → outgo card ids */
  const placed = new Map<string, Set<string>>()
  const userCards = (state.outgoCards ?? []).filter(
    (c): c is OutgoCard & { kind: 'regular' | 'general' } => c.kind !== 'deposit',
  )
  const sourceOf = (c: OutgoCard) => {
    const s = outgoCardSource(state, c)
    return s === '' ? payId : s
  }
  const accountOfCard = (accountId: string | null) => card(onPay(accountId) ? payId : accountId).id
  const userCard = (type: OutgoItemType, id: string, accountId: string | null) => {
    const c = userCards.find((x) => x.items.some((i) => i.type === type && i.id === id))
    return c && accountOfCard(sourceOf(c)) === accountOfCard(accountId) ? c : undefined
  }
  const box = (id: string, make: () => Omit<MfOutgo, 'id' | 'amount' | 'items' | 'moved'>) => {
    let o = outgoById.get(id)
    if (!o) {
      o = { id, amount: 0, items: [], moved: [], ...make() }
      outgoById.set(id, o)
      outgo.push(o)
    }
    return o
  }
  const put = (o: MfOutgo, it: MfItem, ref: { type: OutgoItemType; id: string }) => {
    o.items.push(it)
    o.amount += it.amount
    if (!o.date || it.date < o.date) o.date = it.date
    const k = `${ref.type}:${ref.id}`
    placed.set(k, (placed.get(k) ?? new Set()).add(o.id))
  }
  const userBox = (c: OutgoCard & { kind: 'regular' | 'general' }) =>
    box(`oc:${c.id}`, () => ({
      kind: 'user',
      userKind: c.kind,
      outgoId: c.id,
      account: accountOfCard(sourceOf(c)),
      accountId: onPay(sourceOf(c)) ? payId : sourceOf(c),
      name: c.name,
      date: '',
    }))
  const ownBox = (kind: 'subs' | 'living' | 'spend', accountId: string | null) =>
    box(`${kind}:${onPay(accountId) ? (payId ?? '') : accountId}`, () => ({
      kind,
      account: accountOfCard(accountId),
      accountId: onPay(accountId) ? payId : accountId,
      name: '',
      date: '',
    }))
  const billBox = (cardId: string, accountId: string, date: string) =>
    box(`bill:${cardId}`, () => ({
      kind: 'bill',
      cardId,
      account: accountOfCard(accountId),
      accountId: onPay(accountId) ? payId : accountId,
      name: (state.cards ?? []).find((c) => c.id === cardId)?.name ?? '',
      date,
    }))
  /** an item that is not a card's: the user's card that holds it on the same account, else the card of its kind */
  const placeLoose = (
    kind: 'subs' | 'living' | 'spend',
    type: OutgoItemType,
    accountId: string | null,
    it: MfItem,
  ) =>
    put(
      userCard(type, it.id, accountId)
        ? userBox(userCard(type, it.id, accountId)!)
        : ownBox(kind, accountId),
      it,
      { type, id: it.id },
    )
  return {
    outgo,
    outgoById,
    placed,
    userCards,
    sourceOf,
    accountOfCard,
    userCard,
    put,
    userBox,
    ownBox,
    billBox,
    placeLoose,
  }
}

export type MfBoxes = ReturnType<typeof makeBoxes>
