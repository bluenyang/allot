import { addYm, ymLabel } from '@allot/core/calc'
import type { AccountTransfer, AllocationKind, AllocationTarget } from '@allot/core/data/types'

import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { accName } from '../../../lib/flow-look'
import { targetToTransfers, transferToTarget } from '../../../lib/send-change'
import { saveBatch, saveItem, type State } from '../../../lib/store'

// What ChangeFromDialog (spec 019 S-16, S-30; rc2-7b) offers and says: the sending accounts it can be changed to, and the
// plan lines of `targetToTransfers` / `transferToTarget` (src/lib/send-change.ts) with the change itself (one change set).

/** The sending accounts offered (S-30: a transfer into the pay account cannot be sent by the pay account). */
export function changeOptions(
  st: State,
  target: AllocationTarget | null,
  transfer: AccountTransfer | null,
  payAcc: string | null,
  payName: string,
) {
  const pick = ['', t('flow.send.pick')] as const
  const tg = target
  if (tg)
    return [
      pick,
      ...st.accounts
        .filter((a) => a.id !== tg.accountId && a.id !== payAcc)
        .map((a) => [a.id, a.name] as const),
    ]
  const x = transfer
  if (!x) return [pick]
  // S-30: a transfer into the pay account cannot be sent by the pay account (no money into the account it comes from)
  const fromPay = x.toAccountId !== payAcc ? [['pay', payName] as const] : []
  return [
    pick,
    ...fromPay,
    ...st.accounts
      .filter((a) => a.id !== x.toAccountId && a.id !== payAcc)
      .map((a) => [a.id, a.name] as const),
  ]
}

const labelOfKind = (k: AllocationKind) => (k === 'fixed' || k === 'remainder' ? 'other' : k)
/** A line of the plan: plain text, or one regular transfer made (a run of months with one amount). */
export interface PlanLine {
  text: string
  run?: true
}
export interface ChangePlanView {
  lines: PlanLine[]
  why?: string
  run?: () => Promise<unknown>
}

/**
 * What the change does, said before it is made, and the changes themselves (one change set): nothing before the month
 * looked at moves, and every amount from it on is kept (rc2-7b). `why` when it cannot.
 */
export function changePlan(
  st: State,
  a: {
    pick: string
    target: AllocationTarget | null
    transfer: AccountTransfer | null
    ym: string
    payName: string
    numbers: Record<string, number>
  },
): ChangePlanView {
  const pick = a.pick
  const tg = a.target
  const m = ymLabel(a.ym)
  const why = (k: string) =>
    k === 'notFixed'
      ? t('flow.change.notFixed', { kind: tg ? t(`flow.label.${labelOfKind(tg.kind)}`) : '' })
      : k === 'noAccount'
        ? t('flow.unlinkedText')
        : t(`flow.change.${k}` as 'flow.change.same', { ym: m })
  if (tg) {
    // the reasons that do not depend on the account picked are said at once
    const probe = targetToTransfers(st, tg, pick || '-', a.ym)
    if (probe.why) return { lines: [], why: why(probe.why) }
    if (!pick) return { lines: [] }
    const runs = probe.runs!
    return {
      lines: [
        { text: t('flow.change.fromMonth', { ym: m }) },
        {
          text: t('flow.change.toTransfer', {
            n: runs.length,
            from: accName(pick),
            to: accName(tg.accountId),
            day: st.settings.transferDay,
          }),
        },
        ...runs.map((r): PlanLine => ({
          run: true,
          text: r.stopYm
            ? t('flow.change.run', {
                from: ymLabel(r.fromYm),
                to: ymLabel(addYm(r.stopYm, -1)),
                amount: fmtMoney(r.amount),
              })
            : t('flow.change.runOpen', { from: ymLabel(r.fromYm), amount: fmtMoney(r.amount) }),
        })),
        {
          text: t(probe.old === 'goes' ? 'flow.change.targetGoes' : 'flow.change.targetStops', {
            name: tg.name,
            ym: m,
          }),
        },
        { text: t('flow.change.restUp', { from: accName(pick) }) },
        { text: t('flow.change.undoNote') },
      ],
      run: () => saveBatch(probe.ops),
    }
  }
  const x = a.transfer
  if (!x || !pick) return { lines: [] }
  if (pick === x.fromAccountId) return { lines: [], why: why('same') }
  if (pick !== 'pay')
    return {
      lines: [
        { text: t('flow.change.moveTransfer', { name: x.name, from: accName(pick) }) },
        { text: t('flow.change.undoNote') },
      ],
      run: () => saveItem('transfers', { ...x, fromAccountId: pick }),
    }
  const p = transferToTarget(st, x, a.ym)
  if (p.why) return { lines: [], why: why(p.why) }
  return {
    lines: [
      { text: t('flow.change.fromMonth', { ym: ymLabel(p.fromYm!) }) },
      {
        text: t('flow.change.toTarget', {
          pay: a.payName,
          name: x.name,
          amount: fmtMoney(x.amount),
          day: st.settings.transferDay,
          phases: p.phases!.map((ph) => `${a.numbers[ph.id] ?? 0}`).join(', '),
          until: p.stopYm ? t('flow.change.until', { ym: ymLabel(p.stopYm) }) : '',
        }),
      },
      {
        text: t(p.old === 'goes' ? 'flow.change.transferGoes' : 'flow.change.transferStops', {
          ym: ymLabel(p.fromYm!),
        }),
      },
      { text: t('flow.change.restDown', { amount: fmtMoney(x.amount) }) },
      { text: t('flow.change.undoNote') },
    ],
    run: () => saveBatch(p.ops),
  }
}
