import { markFor } from '../../../components/spend/useActual'
import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import {
  bufferPayText,
  howText,
  leftOf,
  md,
  payShort,
  roundLabel,
  ymText,
  type Item,
} from './instData'

/** A card in the list: the design's lines, the strip and its legend. */
export const instCard = (i: Item) => {
  const r = i.now ?? i.next ?? i.last
  const of = i.now ? { kind: 'round' as const, spending: i.s, round: i.now } : null
  const nextNo = i.next?.no
  const cells = i.live.map((x) => {
    const st =
      x.state === 'paid'
        ? ('paid' as const)
        : x.no === nextNo
          ? ('next' as const)
          : ('left' as const)
    const what =
      st === 'paid'
        ? t('spending.inst.st.paid')
        : st === 'next'
          ? t('spending.inst.st.next')
          : t('spending.inst.st.left')
    return {
      state: st,
      tip: `${roundLabel(i.s, x.no)} · ${what} · ${md(x.date)} · ${fmtMoney(x.amount)}`,
    }
  })
  const legend = [
    {
      state: 'paid' as const,
      label: t('spending.inst.st.paid'),
      value: t('spending.d22.legendN', { n: i.paidN, amount: fmtMoney(i.paidSum) }),
    },
    {
      state: 'next' as const,
      label: t('spending.inst.st.next'),
      value: i.next
        ? t('spending.d22.legendNext', { no: i.next.no, date: md(i.next.date) })
        : t('spending.d22.none'),
    },
    {
      state: 'left' as const,
      label: t('spending.inst.st.left'),
      value: t('spending.d22.legendN', { n: leftOf(i).leftN, amount: fmtMoney(leftOf(i).leftSum) }),
    },
  ]
  const state = i.s.cancelled
    ? t('spending.inst.state.cancelled')
    : i.done
      ? t('spending.inst.state.done')
      : t('spending.inst.state.active')
  return {
    i,
    of,
    amount: fmtMoney(r?.amount ?? 0),
    eachLbl: t(`spending.inst.eachLbl.${i.s.how as 'installment'}`),
    cells,
    legend,
    state,
    mk: of ? markFor(of, i.s.name) : null,
    note: [
      howText(i.s),
      bufferPayText(i.s),
      i.next
        ? t('spending.inst.next', { date: md(i.next.date) })
        : i.s.cancelled && i.left.length
          ? t('spending.inst.cancelledNext')
          : t('spending.inst.finished', { ym: i.last ? ymText(i.last.date) : '—' }),
      payShort(i.s),
    ]
      .filter(Boolean)
      .join(' · '),
    off: i.s.cancelled || i.done,
  }
}
export type InstCardData = ReturnType<typeof instCard>
