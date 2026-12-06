// English messages: The money flow page.
import type { Messages } from '../../ko'
import { flowMainEn } from './main'
import { flowMoreEn } from './more'

export const flowEn = {
  flow: {
    ...flowMainEn,
    ...flowMoreEn,
  },
} satisfies Pick<Messages, 'flow'>
