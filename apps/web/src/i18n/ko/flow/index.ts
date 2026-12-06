// Korean messages: The money flow page.
import { flowMainKo } from './main'
import { flowMoreKo } from './more'

export const flowKo = {
  flow: {
    ...flowMainKo,
    ...flowMoreKo,
  },
} as const
