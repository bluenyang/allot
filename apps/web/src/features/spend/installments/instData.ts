import {
  addYm,
  bufferBill,
  cardBillDate,
  cardBillYm,
  needsHolidays,
  spendingKrw,
  ymLabel,
} from '@allot/core/calc'
import type { Card, Spending, SpendingRound } from '@allot/core/data/types'
import { computed } from 'vue'

import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { monthShort } from '../../../lib/format'
import { offDays } from '../../../lib/holidays-lazy'
import { roundYmOf, ymOfDay } from '../../../lib/month'
import { store } from '../../../lib/store'

// the month a date lies in: the one whose period holds it (spec 018 S-3)
export const mon = (d: string) => monthShort(Number(ymOfDay(d).slice(5, 7)))
export const monOf = (m: string) => monthShort(Number(m.slice(5, 7)))
export const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
export const ymText = (d: string) => ymLabel(ymOfDay(d)).replace('.', '. ')
/** the holidays around the card bill of something bought on `s.bought` */
function billOff(s: Spending, card: Card | null) {
  const ym = cardBillYm(s.bought, card, store.settings)
  return !needsHolidays(store.settings, store.schedules)
    ? new Set<string>()
    : (offDays(store.holidaySets, `${addYm(ym, -1)}-01`, `${addYm(ym, 2)}-01`) ?? new Set<string>())
}
/** The card bill date of a buffer use (its note): the first billing date after the card's usage period, moved for holidays. */
export function billOf(s: Spending, card: Card | null) {
  return cardBillDate(s.bought, card, store.settings, billOff(s, card))
}

/** The KRW principal as it was fixed when the spending was saved: its own rate and buffer (S-3). */
const principalOf = (s: Spending) =>
  spendingKrw(s.amount, s.currency, {
    fxRate: s.fxRate ?? store.settings.fxRate,
    fxBuffer: s.fxBuffer ?? store.settings.fxBuffer,
  })
/** The total: the principal plus the fee (only a card installment has one). */
export const totalOf = (s: Spending) =>
  principalOf(s) + (s.how === 'installment' && s.payBy === 'card' ? s.fee : 0)

export const howText = (s: Spending) =>
  `${t(`spending.inst.howText.${s.how as 'installment'}`, { n: s.count })}${s.how === 'installment' ? ` · ${s.fee > 0 ? t('spending.inst.withFee') : t('spending.inst.free')}` : ''}`
export function roundLabel(sp: Spending, no: number) {
  return no <= sp.count
    ? t(sp.how === 'buffer' ? 'spending.inst.refillOf' : 'spending.inst.roundOf', {
        no,
        n: sp.count,
      })
    : t('spending.inst.payoffRound')
}
/** spec 027 R-1: a buffer use's one card payment ("카드 결제 {date} {amount}"), or '' for another spending */
export function bufferPayText(sp: Spending) {
  if (sp.how !== 'buffer') return ''
  const card = sp.cardId ? (store.cards.find((c) => c.id === sp.cardId) ?? null) : null
  // the same line the calendar, 현황 and the projection read (spec 027 D-1): its live rounds' sum, not the principal
  const bill = bufferBill(sp, card, store.settings, billOff(sp, card))
  return bill?.amount
    ? t('spending.inst.bufferPay', { date: md(bill.date), amount: fmtMoney(bill.amount) })
    : ''
}

/** A cancelled one's rounds left count nowhere: 남음 shows them as 0. */
export const leftOf = (i: Item) => ({
  leftN: i.s.cancelled ? 0 : i.left.length,
  leftSum: i.s.cancelled ? 0 : i.leftSum,
})
export const payShort = (x: Spending) => {
  const c = x.cardId ? store.cards.find((y) => y.id === x.cardId) : undefined
  if (c) return c.name + (c.last4 ? ` ${c.last4}` : '')
  return t(`spending.gen.pay.${x.payBy}` as 'spending.gen.pay.card')
}

/** Every installment, split and buffer use with the numbers a row, a card and the details need. */
export function useInstItems(ym: () => string) {
  const inst = computed(() => store.spendings.filter((s) => s.how !== 'lump'))
  const items = computed(() =>
    inst.value.map((s) => {
      const live = s.rounds.filter((r) => r.state !== 'merged').sort((a, b) => a.no - b.no)
      const left = live.filter((r) => r.state === 'left')
      const paid = live.filter((r) => r.state === 'paid')
      const next = s.cancelled ? undefined : left[0]
      const last = live[live.length - 1]
      const sum = (l: SpendingRound[]) => l.reduce((a, r) => a + r.amount, 0)
      // the round the page's month counts (a card bill with the pay before it, spec 018 S-5): its actual amount is written here
      const now = s.cancelled ? undefined : live.find((r) => roundYmOf(s, r) === ym())
      return {
        s,
        live,
        left,
        paid,
        next,
        last,
        now,
        n: live.length,
        paidN: paid.length,
        leftSum: sum(left),
        paidSum: sum(paid),
        liveSum: sum(live),
        done: !left.length,
        active: !s.cancelled && !!left.length,
      }
    }),
  )
  return { inst, items }
}
export type Item = ReturnType<typeof useInstItems>['items']['value'][number]
