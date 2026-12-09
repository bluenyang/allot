// AI proposals: the shapes the server sends.
export interface RowChange {
  table: string
  op: 'insert' | 'update' | 'delete'
  key: Record<string, string>
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
}
export interface Delta {
  before: number
  after: number
}
export interface MonthPreview {
  month: string
  transferKrw: Delta
  neededKrw: Delta
  distribution: {
    targetId: string
    name: string
    kind: string
    amountKrw: { before: number | null; after: number | null }
  }[]
  remainderKrw: Delta
}
export type Status = 'pending' | 'applied' | 'rejected' | 'expired' | 'stale'
export interface Proposal {
  id: string
  /** spec 015 S-9: made with an API key, or by an app connected with OAuth (then keyName is the app's name) */
  source?: 'api_key' | 'oauth'
  keyName: string
  keyUsable: boolean
  confirm: 'ui' | 'chat'
  note: string | null
  status: Status
  createdAt: string
  expiresAt: string
  decidedAt: string | null
  decidedBy: 'user' | 'key' | null
  changeSetId: string | null
  revertOf: string | null
  preview: { rows: RowChange[]; months: MonthPreview[] }
}

export const HANDLED_PAGE = 20
