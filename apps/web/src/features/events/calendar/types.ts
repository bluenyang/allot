import { t, type MessageKey } from '../../../i18n'

/** 'in' and 'out': the user's own monthly dates (spec 013 S-22), by the way the money goes. */
export type CalKind =
  | 'pay'
  | 'income'
  | 'extra'
  | 'transfer'
  | 'billing'
  | 'in'
  | 'out'
  | 'move'
  | 'sub'
  | 'spend'
  | 'change'
  | 'plan'
  | 'holiday'
// 'move': a regular transfer between two accounts (spec 019 S-8)
// spec 022 R-7 (일정): 'income' a regular income on its day, 'extra' money that came in once, 'plan' a phase, a target or a
// Savings / Investment item that starts or stops sending (on the transfer date of its month: the split is when it applies)
/**
 * The state of an event's amount (spec 022 R-7): an income 'expected' or 'received' (something written down for it that
 * month; `krw` is then what came in); a charge or a round 'expected', 'actual' (an actual amount written down: `krw` is it),
 * 'paid' (a round marked paid) or 'due' (its day has passed and nothing is written down); a plan 'starts' or 'stops'.
 */
export type CalState = 'expected' | 'received' | 'actual' | 'paid' | 'due' | 'starts' | 'stops'
/** What an event belongs to, so a screen can open its editor or its page. */
export interface CalRef {
  list:
    | 'salary'
    | 'incomes'
    | 'incomeExtras'
    | 'transfers'
    | 'schedules'
    | 'subscriptions'
    | 'spendings'
    | 'planChanges'
    | 'phases'
    | 'targets'
    | 'accounts'
    | 'cards'
    | 'split'
  id: string
}
/**
 * `name` and `krw` are set for every event with an amount (the agenda shows the amount apart from the name); `name` also for
 * an own date. `expected` is the planned amount when `krw` is what came in or was paid instead; `ym` the month (of the user's
 * month basis) the amount belongs to.
 */
export interface CalEvent {
  date: string
  title: string
  kind: CalKind
  name?: string
  krw?: number
  expected?: number
  state?: CalState
  ym?: string
  ref?: CalRef
}

export const kindLabel = (kind: CalKind) =>
  t(
    (kind === 'in' || kind === 'out'
      ? `schedule.kind.${kind}`
      : `calendar.kind.${kind}`) as MessageKey,
  )

/** The design's four meanings of a day's event (들어옴 · 보냄 · 빠짐 · 계획); a holiday has none. */
export type CalTone = 'in' | 'send' | 'spend' | 'plan' | 'none'
const TONE: Record<CalKind, CalTone> = {
  pay: 'in',
  income: 'in',
  extra: 'in',
  in: 'in',
  transfer: 'send',
  move: 'send',
  billing: 'spend',
  sub: 'spend',
  spend: 'spend',
  out: 'spend',
  change: 'plan',
  plan: 'plan',
  holiday: 'none',
}
export const calTone = (kind: CalKind): CalTone => TONE[kind]
