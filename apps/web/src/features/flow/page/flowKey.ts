import { inject, type InjectionKey } from 'vue'

import type { FlowPage } from './useFlowPage'

export const flowKey: InjectionKey<FlowPage> = Symbol('flow')

/** The page state the Flow screen provides (its sections take what they show from it). */
export function useFlow(): FlowPage {
  const page = inject(flowKey)
  if (!page) throw new Error('useFlow: no Flow page above')
  return page
}
