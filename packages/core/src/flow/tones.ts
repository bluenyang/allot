import type { Account, AllocationKind, AllocationTarget } from '../data/types.ts'

/** The meaning a place of the money flow is drawn in (the kit's meaning colours, `src/components/ui/tone.ts`). */
export type FlowTone = 'living' | 'spend' | 'saving' | 'invest' | 'rest' | 'out' | 'in' | 'bal'

/**
 * The parts of the month's ratio bar (rc2-10 item 3): one per label (spec 019 S-25 — the kind is the label, and the label
 * names the colour and the group), then the month's spendings no target sends, then the left over. In this order.
 */
export const BAR_KEYS = [
  'living',
  'subscriptions',
  'saving',
  'invest',
  'other',
  'spend',
  'rest',
] as const
export type BarKey = (typeof BAR_KEYS)[number]
export type BarParts = Record<BarKey, number>
/** The bar part of a label: 기타 is a fixed target (the remainder target is the left over's part). */
export const barKeyOf = (kind: AllocationKind): BarKey =>
  kind === 'fixed' ? 'other' : kind === 'remainder' ? 'rest' : kind
/**
 * The colour of each label (spec 019 S-1, S-25; rc2-10 item 3): 생활 living, 구독 spend, 저축 saving, 투자 invest, 기타 out
 * (보냄), 여유 rest. The label alone decides it (up to rc2-10 a fixed target took the group of its account).
 */
export const LABEL_TONE: Record<AllocationKind, FlowTone> = {
  living: 'living',
  subscriptions: 'spend',
  saving: 'saving',
  invest: 'invest',
  fixed: 'out',
  remainder: 'rest',
}
/** The tone of a target (S-1 "one colour per meaning"): its label's (`LABEL_TONE`), on the map, 현황 and the bar alike. */
export function targetTone(
  t: Pick<AllocationTarget, 'kind'> & { accountId?: string | null },
  _accounts?: readonly Pick<Account, 'id' | 'use'>[],
): FlowTone {
  return LABEL_TONE[t.kind]
}
