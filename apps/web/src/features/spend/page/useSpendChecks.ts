import { useActual, type ActOpen } from '../../../components/spend/useActual'
import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import type { SpendCheck } from '../../../lib/spend-checks'

/** The actual-amount dialog of the page and the 확인할 것 list's way into it. */
export function useSpendChecks() {
  const A = useActual()
  const openAct = (of: ActOpen['of'], name: string, when?: string) => A.open(of, name, when)
  const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
  function openCheck(c: SpendCheck) {
    if (c.line.kind === 'sub')
      openAct(
        { kind: 'sub', sub: c.line.sub.sub, ym: c.line.sub.ym },
        c.name,
        c.line.sub.dates.map(md).join(', '),
      )
    else
      openAct(
        { kind: 'round', spending: c.line.round.spending, round: c.line.round.round },
        c.name,
        md(c.date),
      )
  }
  const checkText = (c: SpendCheck) =>
    c.kind === 'diff'
      ? {
          title: t('spending.d22.checkDiff', { name: c.name }),
          sub: t('spending.d22.checkDiffSub', {
            est: fmtMoney(c.expected),
            act: fmtMoney(c.actual ?? 0),
            diff: `${c.diff > 0 ? '+' : '−'}${fmtMoney(Math.abs(c.diff))}`,
          }),
        }
      : {
          title: t('spending.d22.checkMissing', { name: c.name }),
          sub: t('spending.d22.checkMissingSub', { date: md(c.date), est: fmtMoney(c.expected) }),
        }

  return { A, openAct, openCheck, checkText }
}
