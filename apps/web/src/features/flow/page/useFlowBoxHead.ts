import { adjustable } from '@allot/core/budget-page'
import { computed } from 'vue'
import { useRouter } from 'vue-router'

import { ink } from '../../../components/ui/tone'
import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { dateLabel } from '../../../lib/flow-look'
import { store } from '../../../lib/store'
import type { FlowMapCards } from './flowMapCards'
import type { FlowBoxData } from './useFlowBoxData'
import type { FlowCore } from './useFlowCore'
import type { FlowDialogs } from './useFlowDialogs'
import type { FlowNames } from './useFlowNames'
import type { FlowPicked } from './useFlowPicked'

/** The info box's head (the design's "고른 카드 내역"): kind, name, amount, a line, 고치기; and its foot line. */
export function useFlowBoxHead(
  core: FlowCore,
  names: FlowNames,
  picked: FlowPicked,
  dialogs: FlowDialogs,
  data: FlowBoxData,
  map: FlowMapCards,
) {
  const router = useRouter()
  const { f, fig, monthName } = core
  const { accKind, targetOf, accountOf } = names
  const { pickedAccount, pickedOutgo, pickedIncome } = picked
  const { accEdit, cardEdit, editOpen, editTarget, editOutgo, remainderTarget } = dialogs
  const { forecast } = data
  const { endBalance } = map
  // ---------- the box's head (the design's "고른 카드 내역"): kind, name, amount, a line, 고치기; its foot line ----------
  const boxHead = computed(() => {
    const a = pickedAccount.value
    if (a) {
      const short = a.pay && a.left < 0
      return {
        kind: accKind(a),
        amount: fmtMoney(a.pay ? a.left : a.inSum),
        color: short ? ink('warn') : a.pay ? ink('rest') : ink('out'),
        sub: a.pay ? t('mf.paySub') : t('mf.accSub', { n: a.in.length }),
      }
    }
    const o = pickedOutgo.value
    if (o)
      return {
        kind: `${t('mf.ck.out')} · ${t(`mf.okind.${o.kind}`)}`,
        amount: fmtMoney(o.amount),
        color: ink('spend'),
        sub: dateLabel(o.date, f.value.period),
      }
    const i = pickedIncome.value
    if (i)
      return {
        kind: t('mf.ck.in'),
        amount: fmtMoney(i.amount),
        color: ink('in'),
        sub: [
          i.extra ? t('flow.extra') : i.received !== null ? t('mf.received') : t('mf.expected'),
          dateLabel(i.date, f.value.period),
        ].join(' · '),
      }
    return null
  })
  /**
   * What 고치기 opens for the picked card: a target's amount (the scope dialog), an outgo card, a card, the income page. An
   * account card (spec 023 R-9) opens the amount of a target that sends to it; one that only gets the left over opens the
   * 여유 전부 target; one that gets nothing opens the account itself — never a target that does not send to it.
   */
  const boxEdit = computed<(() => void) | null>(() => {
    const a = pickedAccount.value
    if (a) {
      const sends = a.in
        .filter((l) => (l.kind === 'target' || l.kind === 'group') && targetOf(l.targetId))
        .map((l) => targetOf(l.targetId)!)
      const amountOf = sends.find((x) => adjustable(x.kind))
      if (amountOf)
        return () => {
          editOpen.value = { targetId: amountOf.id }
        }
      if (sends[0]) return () => editTarget(sends[0]!.id)
      const rt = remainderTarget.value
      if (rt && (rt.accountId === a.accountId || a.in.some((l) => l.kind === 'rest')))
        return () => editTarget(rt.id)
      const acc = accountOf(a)
      return acc
        ? () => {
            accEdit.value = acc
          }
        : null
    }
    const o = pickedOutgo.value
    if (o?.kind === 'user') return () => editOutgo(o.outgoId)
    if (o?.kind === 'bill' && store.cards.find((c) => c.id === o.cardId))
      return () => {
        cardEdit.value = store.cards.find((c) => c.id === o.cardId)!
      }
    if (pickedIncome.value)
      return () => {
        void router.push('/income')
      }
    return null
  })
  const boxFoot = computed(() => {
    const a = pickedAccount.value
    // spec 026 R-5: an account with a balance record also says its balance at the month's end, the card's number
    const endLine = () => {
      if (!a || !forecast.value?.bars.some((b) => b.current)) return null
      const bal = endBalance.value.get(a.id) ?? 0
      return {
        k: t('mf.footEnd', { month: monthName.value }),
        v: fmtMoney(bal),
        ...(bal < 0 ? { color: 'text-warn-ink' } : {}),
      }
    }
    if (a?.pay) {
      const end = endLine()
      return {
        warn: a.left < 0,
        items: [
          {
            k: t('mf.footRest'),
            v: fmtMoney(a.left),
            color: a.left < 0 ? ink('warn') : ink('rest'),
            strong: true,
          },
          ...(end ? [end] : []),
        ],
      }
    }
    if (a) {
      // spec 026 R-5: the month's end balance as the card counts it, below zero too (the bar only stops at 0)
      const end = endLine()
      return {
        warn: !!end && (endBalance.value.get(a.id) ?? 0) < 0,
        items: [end ?? { k: t('flow.leftHere'), v: fmtMoney(a.left) }],
      }
    }
    if (pickedOutgo.value)
      return {
        warn: false,
        items: [
          { k: t('mf.footOut', { month: monthName.value }), v: fmtMoney(pickedOutgo.value.amount) },
        ],
      }
    if (pickedIncome.value)
      return {
        warn: fig.value.left < 0,
        items: [
          {
            k: t('mf.footLeft'),
            v: fmtMoney(fig.value.left),
            color: fig.value.left < 0 ? ink('warn') : undefined,
            strong: true,
          },
        ],
      }
    return null
  })
  return { boxHead, boxEdit, boxFoot }
}
