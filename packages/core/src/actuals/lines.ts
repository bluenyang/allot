import type { ActualAmount, Spending, SpendingRound, Subscription } from '../data/types.ts'
import type { IncomeLine } from '../income/income.ts'
import type { MonthState } from '../money/state.ts'
import { roundActual } from './keys.ts'

/**
 * One line as the screens mark it (spec 020 R-3): `expected`, what was really paid (`actual`, null while it is 예상),
 * `diff` = actual − expected (0 while 예상), `confirmed` (확인됨), and the row written down (`record`) when there is one.
 * A round in state paid with nothing written down is confirmed at its round amount (D-4: the same number as before).
 */
export interface ActualLine {
  expected: number
  actual: number | null
  diff: number
  confirmed: boolean
  record?: ActualAmount
}

export function actualLine(
  expected: number,
  record: ActualAmount | undefined,
  paid = false,
): ActualLine {
  if (record)
    return {
      expected,
      actual: record.amount,
      diff: record.amount - expected,
      confirmed: true,
      record,
    }
  if (paid) return { expected, actual: expected, diff: 0, confirmed: true }
  return { expected, actual: null, diff: 0, confirmed: false }
}

/** A spending's round as a line (D-1, D-4): expected its round amount, confirmed by an actual or by the paid state. */
export const roundLine = (
  state: Pick<MonthState, 'actuals'>,
  spending: Pick<Spending, 'id' | 'how'>,
  round: Pick<SpendingRound, 'no' | 'amount' | 'state'>,
): ActualLine =>
  actualLine(round.amount, roundActual(state.actuals, spending, round), round.state === 'paid')

/** An income line as a line (D-2: the receipts are its actual): confirmed once something was received for it. */
export const incomeActualLine = (line: Pick<IncomeLine, 'expected' | 'received'>): ActualLine =>
  line.received === null
    ? { expected: line.expected, actual: null, diff: 0, confirmed: false }
    : {
        expected: line.expected,
        actual: line.received,
        diff: line.received - line.expected,
        confirmed: true,
      }

/** A subscription's month: its charges in the month's period and the expected sum (in KRW at the rate, no buffer), with its line. */
export interface SubActual extends ActualLine {
  sub: Subscription
  ym: string
  dates: string[]
  /** charged from the account the salary comes into, which no transfer fills (`subOffPay`): its difference is the left over's (Q-7) */
  offPay: boolean
}
/** A round of the month (`monthOutgo`) with its line; `from` says where a difference goes (D-3). */
export interface RoundActual extends ActualLine {
  spending: Spending
  round: SpendingRound
  ym: string
  from: 'remainder' | 'subs'
  accountId: string | null
}
