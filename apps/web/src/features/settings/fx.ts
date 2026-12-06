/** A row of the list: USD (id null) or a listed currency. */
export interface FxRow {
  id: string | null
  code: string
  rate: number
  buffer: number
  auto: boolean
  autoAt?: string | null
  autoError?: string | null
}
