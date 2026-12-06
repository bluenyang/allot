import type { MonthState } from '../money/state.ts'
import type { FlowKind, MoneyFlow } from './money-flow-types.ts'

/**
 * The kind of every account (R-2), whatever the month: its `use` (spec 023 R-1: the one value, set in the account dialog;
 * the targets that send to it no longer decide it). The pay account is 'pay'.
 */
export function accountKinds(
  state: Pick<MonthState, 'targets' | 'settings' | 'accounts'>,
): Record<string, FlowKind> {
  const out: Record<string, FlowKind> = {}
  for (const a of state.accounts ?? []) {
    out[a.id] = a.id === state.settings.payAccountId ? 'pay' : (a.use ?? 'other')
  }
  return out
}

/** The account cards of one kind (생활·저축·투자 read this; R-2, R-5). */
export const accountsOfKind = (f: Pick<MoneyFlow, 'accounts'>, kind: FlowKind) =>
  f.accounts.filter((a) => a.kind === kind)
