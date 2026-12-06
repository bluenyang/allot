import { m, MsgError, type Msg } from '../messages'

export type Row = Record<string, unknown>

/** A rule the request breaks: the transaction rolls back and the client gets 400 with this message. */
export class Rejected extends MsgError {}

/** A rule one operation of a list breaks; `index` is its place in the list (0-based). */
export class OpRejected extends Rejected {
  constructor(
    public index: number,
    ref: Msg,
  ) {
    super(ref)
  }
}

/** The message for a database constraint error (a bad reference, a duplicate, a value out of range); null for any other error. */
export function constraintMessage(e: unknown): Msg | null {
  const err = e as { code?: string; cause?: { code?: string } }
  const code = err?.code ?? err?.cause?.code
  if (code === '23503') return m('fkMissing')
  if (code === '23505') return m('duplicate')
  if (['23514', '22P02', '22003', '22007', '22008'].includes(code ?? '')) return m('outOfRange')
  return null
}
