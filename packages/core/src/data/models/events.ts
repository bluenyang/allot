export type EventKind =
  | '통장'
  | '구독'
  | '분배'
  | '정책'
  | '세금'
  | '카드'
  | '저축'
  | '수입'
  | '대출'
  | '투자'
export type EventState = 'done' | 'doing' | 'todo'

export interface PlanEvent {
  id: string
  when: string // YYYY-MM 또는 YYYY-MM~MM
  kind: EventKind
  title: string
  state: EventState
}

export interface CheckItem {
  id: string
  text: string
  done: boolean
}
