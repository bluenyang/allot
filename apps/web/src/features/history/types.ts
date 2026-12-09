export interface Change {
  id: number
  tableName: string
  rowKey: Record<string, string>
  op: 'insert' | 'update' | 'delete'
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
}
export interface ChangeSet {
  id: string
  at: string
  /** system: the server's daily rate refresh (spec 013 S-23) */
  actorKind: 'user' | 'api_key' | 'system' | 'oauth_app'
  /** The AI key's name when an AI key made the set (spec 009). */
  actorLabel: string | null
  method: string
  path: string
  revertOf: string | null
  revertedBy: string | null
  changes: Change[]
}

export const OP = { insert: 'insert', update: 'update', delete: 'delete' } as const
/** What the opposite change was, for a set that reverts another. */
export const WAS = { insert: 'delete', delete: 'insert', update: 'update' } as const
export const HIDDEN = new Set(['userId', 'seq', 'id'])

/** The item kinds the kind filter offers. */
export const KIND_IDS = [
  'subscription',
  'plan_change',
  'living',
  'living_item',
  'living_phase_amount',
  'allocation_target',
  'phase',
  'phase_amount',
  'remainder_split',
  'bank_account',
  'account_phase_amount',
  'account_balance',
  'card',
  'debt',
  'plan_event',
  'check_item',
  'settings',
  'preference',
  'holiday_set',
  'spending',
  'spending_round',
  'actual_amount',
  'month_adjust',
  'foreign_currency',
  'schedule_item',
  'income_item',
  'income_receipt',
  'income_extra',
  'account_transfer',
  'outgo_card',
  'outgo_card_item',
]
