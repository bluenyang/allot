import { randomUUID } from 'node:crypto'

import { addYm, todayIn } from '@allot/core/calc'

import type { Collected } from '../changes'
import { lockAll, Recorder } from '../changes'
import * as t from '../db/schema'
import { asUser, lockFor } from '../db/scope'
import { thisMonth, type Data } from '../mcp/views'
import { m } from '../messages'
import { OpInvalid, parseOp, type Op } from '../ops'
import { hashState, incomeLine, monthPreview } from '../preview'
import { readState } from '../state'
import { expireDue, pendingCount, AI_META, run, PreviewDone, stripRow } from './run'
import {
  MAX_OPS,
  MAX_PENDING,
  TTL_MS,
  ProposalError,
  sourceOf,
  actorOf,
  view,
  type KeyInfo,
  type ProposalView,
} from './types'

// ── Propose ──
export interface ProposeInput {
  changes?: unknown[]
  revertOf?: string
  note?: string
}

/**
 * Check, try and store a proposal. Nothing of the user's data changes here: the operations are applied
 * in a transaction that is always rolled back, and what they did is the preview.
 */
export async function propose(
  uid: string,
  key: KeyInfo,
  input: ProposeInput,
): Promise<ProposalView> {
  let ops: Op[] = []
  if (input.revertOf !== undefined) {
    if (input.changes?.length)
      throw new ProposalError(
        'invalid',
        m('invalidInput'),
        undefined,
        'Give either changes or a change set to revert, not both.',
      )
  } else {
    const raw = input.changes ?? []
    if (raw.length < 1 || raw.length > MAX_OPS)
      throw new ProposalError(
        'invalid',
        m('invalidInput'),
        undefined,
        `A proposal holds 1 to ${MAX_OPS} changes.`,
      )
    try {
      ops = raw.map((o, i) => parseOp(o as Op, i))
    } catch (e) {
      if (e instanceof OpInvalid)
        throw new ProposalError('invalid', m('invalidInput'), e.index, e.message)
      throw e
    }
  }
  const revertOf = input.revertOf ?? null

  const rows: Collected[] = []
  let before: Data | undefined
  let after: Data | undefined
  let baseHash = ''
  try {
    await asUser(uid, async (q) => {
      await lockAll(q, uid) // before the data is read, so what is hashed is what the operations see
      const state = await readState(q, uid)
      baseHash = hashState(state)
      before = state as unknown as Data
      await run(
        q,
        uid,
        new Recorder(
          q,
          uid,
          actorOf(sourceOf(key), key.id),
          { ...AI_META, actorLabel: key.name },
          rows,
        ),
        ops,
        revertOf,
      )
      after = (await readState(q, uid)) as unknown as Data
      throw new PreviewDone() // always: nothing stays
    })
  } catch (e) {
    if (!(e instanceof PreviewDone)) throw e
  }
  if (!rows.length || !before || !after) throw new ProposalError('invalid', m('proposalNoEffect'))

  // this month in the user's time zone (spec 013 S-22), by the month basis the user has now (spec 018 S-3): each side
  // of the preview then reads that month name by its own basis
  const ym = thisMonth(before, todayIn(before.preferences?.timezone))
  const preview = {
    // an income row also has a line in words with the left over of its month (spec 014 S-10)
    rows: rows.map((r) => {
      const line = incomeLine(r, before!, after!)
      return {
        table: r.table,
        op: r.op,
        key: r.key,
        before: stripRow(r.before),
        after: stripRow(r.after),
        ...(line ? { line } : {}),
      }
    }),
    months: [ym, addYm(ym, 1)].map((x) => monthPreview(before!, after!, x)),
  }
  const now = Date.now()
  return asUser(uid, async (q) => {
    await lockFor(q, 'proposal', uid)
    await expireDue(q, uid)
    if ((await pendingCount(q, uid)) >= MAX_PENDING)
      throw new ProposalError('too_many', m('proposalTooMany', { max: MAX_PENDING }))
    const [row] = await q
      .insert(t.mcpProposal)
      .values({
        userId: uid,
        id: randomUUID(),
        sourceKind: sourceOf(key),
        keyId: key.id,
        keyName: key.name,
        confirm: key.confirm,
        ops,
        note: input.note?.trim() || null,
        baseHash,
        preview,
        status: 'pending',
        expiresAt: new Date(now + TTL_MS[key.confirm]).toISOString(),
        revertOf,
      })
      .returning()
    return view(row!, true)
  })
}
