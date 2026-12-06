import { type Recorder } from '../changes'
import type { Db } from '../db/client'
import { lockFor } from '../db/scope'
import type { MsgError } from '../messages'
import { m, issueMessage, text } from '../messages'
import { LOCK_ORDER, locksOf, applyOp, type Op, type OpResult } from './apply'
import { Rejected, OpRejected, constraintMessage } from './errors'
import { resourceOf, AI_RESOURCES } from './singles'

// ── Lists of operations (an AI proposal) ──
/** An operation that is not valid: carries the reason, in English (it goes to an AI client). */
export class OpInvalid extends Error {
  constructor(
    public index: number,
    reason: string,
  ) {
    super(`change ${index + 1}: ${reason}`)
  }
}

/** Check an operation against its resource's schema and the shape rules (id for update/delete); returns it with `data` parsed. */
export function parseOp(raw: Op, index: number, allowed: readonly string[] = AI_RESOURCES): Op {
  const r = resourceOf(raw.resource)
  if (!r || !allowed.includes(raw.resource))
    throw new OpInvalid(index, `resource "${raw.resource}" cannot be changed`)
  if (r.kind === 'single' || r.kind === 'living') {
    if (raw.action !== 'update') throw new OpInvalid(index, `${raw.resource} can only be updated`)
    if (raw.id !== undefined) throw new OpInvalid(index, `${raw.resource} has no id`)
  } else {
    if (raw.action !== 'create' && !raw.id) throw new OpInvalid(index, `${raw.action} needs an id`)
    if (raw.action === 'create' && raw.id !== undefined)
      throw new OpInvalid(index, 'create takes no id (the server assigns it)')
  }
  if (raw.action === 'delete') {
    if (raw.data !== undefined) throw new OpInvalid(index, 'delete takes no data')
    return { resource: raw.resource, action: 'delete', id: raw.id }
  }
  if (raw.data === undefined) throw new OpInvalid(index, `${raw.action} needs data`)
  const parsed = r.schema.safeParse(raw.data)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]!
    const where = issue.path.length ? `${issue.path.join('.')}: ` : ''
    throw new OpInvalid(index, `${where}${issueMessage('en', issue)}`)
  }
  return {
    resource: raw.resource,
    action: raw.action,
    ...(raw.id !== undefined ? { id: raw.id } : {}),
    data: parsed.data,
  }
}

/**
 * Apply operations in order in the caller's transaction; the first problem throws and the caller's
 * transaction rolls everything back. Locks are taken first, all in one order, so two lists (or a
 * list and a screen write) cannot deadlock.
 */
export async function applyOps(q: Db, uid: string, rec: Recorder, ops: Op[]): Promise<OpResult[]> {
  const need = new Set(ops.flatMap(locksOf))
  for (const name of LOCK_ORDER) if (need.has(name)) await lockFor(q, name, uid)
  const results: OpResult[] = []
  for (const [i, op] of ops.entries()) {
    let res: OpResult
    try {
      res = await applyOp(q, uid, rec, op)
    } catch (e) {
      if (e instanceof Rejected) throw new OpRejected(i, e.ref)
      const known = constraintMessage(e)
      if (known) throw new OpRejected(i, known)
      throw e
    }
    if (!res.found) throw new OpRejected(i, m('itemNotFound'))
    results.push(res)
  }
  return results
}

/** The resources a screen's list of operations may change (`applyBatch`, spec 019 S-15, S-16). */
export const BATCH_RESOURCES: readonly string[] = ['targets', 'transfers', 'phases']

/** A reference to the row an earlier create of the same list made: `$new:<index of that operation>`. */
const NEW_REF = /^\$new:(\d+)$/

/**
 * Apply a screen's list of operations as one change set (spec 019 S-16: a target that becomes a regular transfer, and
 * back, is one change that one revert takes back; S-15: a new target with its phase amount). Like `applyOps`, in the
 * caller's transaction with the locks taken first; each operation is checked with its resource's schema just before it
 * runs, after the references in it are filled in: `$new:<n>` in its `id`, in a field of its data whose name ends in
 * `Id`, and as a key of its data's `amounts` names the row operation n created (n must come before it).
 */
export async function applyBatch(
  q: Db,
  uid: string,
  rec: Recorder,
  raws: Op[],
): Promise<OpResult[]> {
  const need = new Set(raws.flatMap(locksOf))
  for (const name of LOCK_ORDER) if (need.has(name)) await lockFor(q, name, uid)
  const made: (string | undefined)[] = []
  const results: OpResult[] = []
  for (const [i, raw] of raws.entries()) {
    const fill = (val: unknown) => {
      const ref = typeof val === 'string' ? NEW_REF.exec(val) : null
      if (!ref) return val
      const id = made[Number(ref[1])]
      if (Number(ref[1]) >= i || !id) throw new OpInvalid(i, `${val} names no create before it`)
      return id
    }
    let data = raw.data
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      data = Object.fromEntries(
        Object.entries(data as Record<string, unknown>).map(([k, val]) => [
          k,
          k.endsWith('Id')
            ? fill(val)
            : k === 'amounts' && val && typeof val === 'object' && !Array.isArray(val)
              ? Object.fromEntries(Object.entries(val).map(([key, x]) => [fill(key) as string, x]))
              : val,
        ]),
      )
    }
    const op = parseOp(
      {
        resource: raw.resource,
        action: raw.action,
        ...(raw.id !== undefined ? { id: fill(raw.id) as string } : {}),
        ...(data !== undefined ? { data } : {}),
      },
      i,
      BATCH_RESOURCES,
    )
    let res: OpResult
    try {
      res = await applyOp(q, uid, rec, op)
    } catch (e) {
      if (e instanceof Rejected) throw new OpRejected(i, e.ref)
      const known = constraintMessage(e)
      if (known) throw new OpRejected(i, known)
      throw e
    }
    if (!res.found) throw new OpRejected(i, m('itemNotFound'))
    made[i] = op.action === 'create' ? (res.row as { id?: string } | undefined)?.id : undefined
    results.push(res)
  }
  return results
}

/** A rejection as one English sentence for an AI client. */
export const rejectionText = (e: MsgError) => text('en', e.ref)
