import { t } from '../../../i18n'
import { downloadCsv, wonCell, type CsvCell } from '../../../lib/csv'
import type { FlowMapCards } from './flowMapCards'
import type { FlowCore } from './useFlowCore'
import type { FlowNames } from './useFlowNames'

/** The CSV of the month's cards, then the links between them. */
export function useFlowCsv(core: FlowCore, names: FlowNames, map: FlowMapCards) {
  const { f, fig, ym, payName } = core
  const { titleOf } = names
  const { mapCards, mapLinks } = map
  // ---------- CSV (spec 022 R-7): the month's cards, then the links between them ----------
  function exportCsv() {
    const H = (k: string) => t(`mf.csv.${k}` as never)
    const x = f.value
    const out: CsvCell[][] = [
      [H('section'), H('kind'), H('name'), H('from'), H('to'), H('date'), H('amount')],
    ]
    for (const c of mapCards.value)
      out.push([H('card'), c.kind, c.name, '', '', c.sub, wonCell(c.amount)])
    for (const l of mapLinks.value)
      out.push([
        H('link'),
        t(`mf.csv.lk.${l.kind}` as never),
        '',
        titleOf(l.from) || l.from,
        titleOf(l.to) || l.to,
        '',
        wonCell(l.amount),
      ])
    out.push([
      H('total'),
      t('flow.kRest'),
      payName.value,
      '',
      '',
      x.transferDate,
      wonCell(fig.value.rest),
    ])
    downloadCsv(`allot-flow-${ym.value}.csv`, out)
  }
  return { exportCsv }
}
