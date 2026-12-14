import { useFlowMapCards } from './flowMapCards'
import { useAccountQuery } from './useAccountQuery'
import { useFlowBoxData } from './useFlowBoxData'
import { useFlowBoxHead } from './useFlowBoxHead'
import { useFlowCore } from './useFlowCore'
import { useFlowCsv } from './useFlowCsv'
import { useFlowDialogs } from './useFlowDialogs'
import { useFlowHead } from './useFlowHead'
import { useFlowMiniMaps } from './useFlowMiniMaps'
import { useFlowNames } from './useFlowNames'
import { useFlowPicked } from './useFlowPicked'
import { useFlowTiles } from './useFlowTiles'
import { usePhone } from './usePhone'

/**
 * 자금 흐름's page state (spec 021; spec 022 R-4: the design canvas's layout). The numbers are `moneyFlow`'s (@allot/core):
 * nothing is worked out here. Each part is a composable of its own; this puts them in one bag the sections inject.
 */
export function useFlowPage() {
  const core = useFlowCore()
  const names = useFlowNames(core)
  const head = useFlowHead(core)
  const tiles = useFlowTiles(core, head)
  const map = useFlowMapCards(core, names)
  const mini = useFlowMiniMaps(core, names, map)
  const picked = useFlowPicked(core, names)
  const dialogs = useFlowDialogs(names)
  useAccountQuery(dialogs.accView, dialogs.accBalance)
  const data = useFlowBoxData(core, names, head, picked)
  const box = useFlowBoxHead(core, names, picked, dialogs, data, map)
  const csv = useFlowCsv(core, names, map)
  return {
    ...core,
    ...names,
    ...head,
    ...tiles,
    ...map,
    ...mini,
    ...picked,
    ...dialogs,
    ...data,
    ...box,
    ...csv,
    ...usePhone(),
  }
}
export type FlowPage = ReturnType<typeof useFlowPage>
