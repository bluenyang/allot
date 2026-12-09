import type { EventState } from '@allot/core/data/types'

import { t, type MessageKey } from '../../i18n'
import type { CalState } from './calendar/types'

/** The 일정 screen's own texts (`timeline.v.*`). */
export const v = (k: string, vars?: Record<string, string | number>) =>
  t(`timeline.v.${k}` as MessageKey, vars ?? {})
export const stateText = (s: CalState) => v(`st.${s}`)
export const stateLabel = (s: EventState) => t(`timeline.state.${s}`)
