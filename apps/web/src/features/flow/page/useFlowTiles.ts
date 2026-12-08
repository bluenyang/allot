import { moneyFlow } from '@allot/core/money-flow'
import { computed } from 'vue'

import type { Tone } from '../../../components/ui/tone'
import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { homeFigures } from '../../../lib/home'
import { store } from '../../../lib/store'
import { monthsAround, trendOf } from '../../../lib/trend'
import type { FlowCore } from './useFlowCore'
import type { FlowHead } from './useFlowHead'

/** The three numbers 들어옴 · 보냄 · 여유 and their trend. */
export function useFlowTiles(core: FlowCore, head: FlowHead) {
  const { ym, thisYm, f, fig, shortName } = core
  const { sentCount } = head
  // the tiles' trend (2026-12-06): 흐름 is the plan, so two months back and three ahead (a phase change shows)
  const flowSeries = computed(() =>
    monthsAround(ym.value, 2).map((m) => ({ ym: m, f: homeFigures(moneyFlow(store, m).money) })),
  )
  const flowTrend = (k: 'in' | 'send' | 'rest') =>
    trendOf(
      flowSeries.value.map(({ ym: m, f: x }) => ({ ym: m, v: x[k] })),
      thisYm,
      `(${t('mf.expected')})`,
    )
  const tiles = computed(() => [
    {
      k: 'in',
      tone: 'in' as Tone,
      label: t('flow.kIn', { n: f.value.incomes.length }),
      value: fmtMoney(f.value.totals.in),
      sub: t('mf.kInLine', { n: f.value.incomes.filter((i) => i.received !== null).length }),
    },
    {
      k: 'send',
      tone: 'out' as Tone,
      label: t('flow.kOut', { n: sentCount.value }),
      value: fmtMoney(fig.value.send),
      sub: t('mf.kSendLine', {
        date: `${Number(f.value.transferDate.slice(5, 7))}/${Number(f.value.transferDate.slice(8, 10))}`,
      }),
    },
    {
      k: 'rest',
      tone: 'rest' as Tone,
      label: t('flow.kRest'),
      value: fmtMoney(fig.value.rest),
      // the same words as 현황's 여유 (design review 2026-12-09: the KPI's 여유 is 들어옴 − 보냄 − 빠짐, the bar's is what
      // is left in the accounts; each says which)
      sub: {
        text: t('flow.kRestSub'),
        tip: [
          t('flow.kLeft', { amount: fmtMoney(fig.value.left) }),
          t('flow.kSpend', { amount: fig.value.out ? `−${fmtMoney(fig.value.out)}` : fmtMoney(0) }),
        ].join('\n'),
      },
      warn: fig.value.rest < 0 ? shortName.value : undefined,
    },
  ])
  return { tiles, flowTrend }
}
