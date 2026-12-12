import { billingDayOf } from '@allot/core/calc'

import { markFor } from '../../../components/spend/useActual'
import { t } from '../../../i18n'
import { fmtDate, fmtMoney } from '../../../lib/display'
import { roundYmOf, ymOfDay } from '../../../lib/month'
import { store } from '../../../lib/store'
import {
  billOf,
  bufferPayText,
  howText,
  md,
  mon,
  monOf,
  roundLabel,
  totalOf,
  ymText,
  type Item,
} from './instData'

/** The opened one's details: stats, how it is paid, the rounds and the notes. */
export function instDetail(i: Item) {
  const sp = i.s
  const totalSub =
    sp.how === 'split'
      ? t('spending.inst.totalSplit')
      : sp.how === 'buffer'
        ? t('spending.inst.totalBuffer')
        : sp.fee > 0
          ? t('spending.inst.totalFee', { p: fmtMoney(totalOf(sp) - sp.fee), f: fmtMoney(sp.fee) })
          : t('spending.inst.totalFree')
  const orig = sp.rounds.filter((r) => r.no <= sp.count).sort((a, b) => a.no - b.no)
  // the per-round amount is the first round that is neither edited nor the last (the last takes the odd won); with none, the first round
  const lastO = orig[orig.length - 1]
  const eachR = orig.find((r) => !r.edited && r !== lastO) ?? orig[0]
  const editedN = sp.rounds.filter((r) => r.edited && r.state !== 'merged').length
  const lastDiffers = !!lastO && !!eachR && lastO !== eachR && lastO.amount !== eachR.amount
  const eachSub =
    [
      ...(lastDiffers ? [t('spending.inst.eachLast', { amount: fmtMoney(lastO!.amount) })] : []),
      ...(editedN ? [t('spending.inst.eachEdited', { n: editedN })] : []),
    ].join(' · ') || t('spending.inst.eachSame', { n: sp.count })
  const end = i.last ? ymText(i.last.date) : '—'
  const leftSum = sp.cancelled ? 0 : i.leftSum
  const leftSub =
    sp.cancelled && i.left.length
      ? t('spending.inst.leftCancelled')
      : i.left.length
        ? t('spending.inst.leftN', { n: i.left.length, ym: end })
        : t('spending.inst.leftDone', { ym: end })
  const per =
    sp.how === 'split'
      ? {
          monthly: t('spending.inst.interval.monthly', {
            day: Number(sp.rounds[0]?.date.slice(8, 10) ?? 1),
          }),
          biweekly: t('spending.inst.interval.biweekly'),
          custom: t('spending.inst.interval.custom'),
        }[sp.interval ?? 'monthly']
      : ''
  // the card (spec 013 S-13): a chosen one names itself and its billing day; a buffer use names the account whose buffer pays
  const c = sp.cardId ? (store.cards.find((x) => x.id === sp.cardId) ?? null) : null
  const acc = c?.accountId ? (store.accounts.find((a) => a.id === c.accountId) ?? null) : null
  const cardLabel = c ? c.name + (c.last4 ? ` ${c.last4}` : '') : t('spending.gen.pay.card')
  const pay =
    sp.how === 'buffer'
      ? acc
        ? t('spending.inst.payBuffer', {
            card: cardLabel,
            account: acc.name,
            buffer: fmtMoney(acc.buffer ?? 0),
          })
        : t('spending.inst.payBufferNone', { card: cardLabel })
      : sp.payBy === 'card'
        ? c
          ? t('spending.inst.payCardNamed', {
              card: cardLabel,
              day: billingDayOf(c, store.settings),
            })
          : t('spending.inst.pay.card', { day: store.settings.billingDay })
        : `${t(`spending.inst.pay.${sp.payBy}` as 'spending.inst.pay.salary')}${per ? ` · ${per}` : ''}`
  // a card installment counts with the pay before each bill (spec 018 S-5); a split, also one paid by card, on the dates it is paid
  const where =
    sp.how === 'buffer'
      ? t('spending.inst.whereBuffer', { account: acc?.name ?? '—' })
      : t(
          `spending.inst.where.${sp.how === 'split' && sp.payBy === 'card' ? 'salary' : sp.payBy}` as 'spending.inst.where.card',
        )
  // an edited round or an early payoff may leave the rounds adding up to something else than the total (S-4)
  const total = totalOf(sp)
  const diff = sp.rounds.some((r) => r.edited || r.state === 'merged') ? i.liveSum - total : 0
  const fee = sp.how === 'installment' && sp.fee > 0 ? sp.fee : 0
  const rem = lastO && eachR ? lastO.amount - eachR.amount : 0
  const notes = [
    sp.cancelled
      ? t('spending.inst.noteCancelled')
      : i.done
        ? t('spending.inst.noteDone')
        : sp.how === 'split'
          ? t('spending.inst.noteSplit')
          : sp.how === 'buffer'
            ? t('spending.inst.noteBuffer', {
                total: fmtMoney(total),
                date: md(billOf(sp, c)),
                account: acc?.name ?? '—',
                month: orig[0] ? mon(orig[0].date) : '—',
                each: fmtMoney(eachR?.amount ?? 0),
              })
            : t('spending.inst.noteCard'),
    ...(fee ? [t('spending.inst.noteFee', { fee: fmtMoney(fee), n: sp.count })] : []),
    ...(!editedN && rem > 0 && sp.how === 'installment'
      ? [t('spending.inst.noteRemainder', { amount: fmtMoney(rem) })]
      : []),
  ]
  const nextNo = i.next?.no
  const rounds = [...sp.rounds]
    .sort((a, b) => a.no - b.no)
    .map((r) => {
      const st =
        r.state === 'merged'
          ? 'merged'
          : r.state === 'paid'
            ? 'paid'
            : r.no === nextNo
              ? 'next'
              : 'left'
      const rym = roundYmOf(sp, r)
      const m = monOf(rym)
      const none = r.state === 'merged' || (sp.cancelled && r.state === 'left')
      const reflect = none
        ? t('spending.inst.reflectNone')
        : sp.payBy === 'subs'
          ? t('spending.inst.reflectSubs', { month: m })
          : t('spending.inst.reflectRem', { month: m })
      const paidIn = !none && rym !== ymOfDay(r.date) ? t('spending.paidIn', { month: m }) : ''
      const of = none ? null : { kind: 'round' as const, spending: sp, round: r }
      return {
        r,
        st,
        label: roundLabel(sp, r.no),
        reflect,
        paidIn,
        rym,
        of,
        mk: of ? markFor(of, `${sp.name} ${roundLabel(sp, r.no)}`) : null,
      }
    })
  const x = diff
  return {
    s: sp,
    notes,
    rounds,
    pay,
    where,
    leftN: i.left.length,
    stats: [
      { k: t('spending.inst.total'), v: fmtMoney(total), x: totalSub },
      { k: t('spending.inst.each'), v: fmtMoney(eachR?.amount ?? 0), x: eachSub },
      {
        k: t('spending.inst.paid'),
        v: fmtMoney(i.paidSum),
        x: i.paidN
          ? t('spending.inst.paidN', { n: i.paidN })
          : i.left[0]
            ? t('spending.inst.paidFrom', { date: md(i.left[0].date) })
            : '—',
      },
      { k: t('spending.inst.left'), v: fmtMoney(leftSum), x: leftSub },
    ],
    diffText: !x
      ? ''
      : t(x > 0 ? 'spending.inst.diffMore' : 'spending.inst.diffLess', {
          amount: fmtMoney(Math.abs(x)),
        }),
    sub: [
      howText(sp),
      bufferPayText(sp),
      t(sp.how === 'split' ? 'spending.inst.boughtSplit' : 'spending.inst.bought', {
        date: fmtDate(sp.bought),
      }),
    ]
      .filter(Boolean)
      .join(' · '),
  }
}
export type InstDetailData = ReturnType<typeof instDetail>
