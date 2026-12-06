import { inject, provide, type InjectionKey, type Ref } from 'vue'

import type { CalendarModel } from './useCalendarModel'
import type { EventEditors } from './useEventEditors'
import type { TimelineModel } from './useTimelineModel'

/** What the 일정 screen's tabs share: the month, the calendar's data, the timeline's filter and the open editors. */
export interface EventsPage {
  ym: Ref<string>
  today: string
  cal: CalendarModel
  tl: TimelineModel
  ed: EventEditors
}
const KEY: InjectionKey<EventsPage> = Symbol('events-page')
export const provideEventsPage = (page: EventsPage) => provide(KEY, page)
export function useEventsPage(): EventsPage {
  const page = inject(KEY)
  if (!page) throw new Error('useEventsPage outside the 일정 screen')
  return page
}
