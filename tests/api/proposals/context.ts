import { randomUUID, randomBytes, createHash } from 'node:crypto'

import { eq } from 'drizzle-orm'

import { Recorder } from '../../../apps/api/src/changes'
import * as a from '../../../apps/api/src/db/auth-schema'
import { sqlClient, db } from '../../../apps/api/src/db/client'
import * as t from '../../../apps/api/src/db/schema'
import { asUser } from '../../../apps/api/src/db/scope'
import type { Op } from '../../../apps/api/src/ops'
import { applyOps, parseOp } from '../../../apps/api/src/ops'
import { ProposalError } from '../../../apps/api/src/proposals'
import type { KeyInfo } from '../../../apps/api/src/proposals'
import { readState } from '../../../apps/api/src/state'

/** The variables that cross from one part of the check to the next (the parts of the old single try block). */
// oxlint-disable-next-line typescript/no-explicit-any
export type Shared = Record<string, any>
export let failed = 0
export const markFailed = () => {
  failed++
}
export const ok = (cond: boolean, msg: string) => {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${msg}`)
  if (!cond) failed++
}
export const code = async (p: Promise<unknown>) => {
  try {
    await p
    return 'ok'
  } catch (e) {
    return e instanceof ProposalError ? e.code : `error:${(e as Error).message}`
  }
}

export const sub = (name: string, over: Record<string, unknown> = {}) => ({
  name,
  category: 'tool',
  plan: 'p',
  amount: 12000,
  currency: 'KRW',
  vat: 0,
  cycle: 'monthly',
  status: 'active',
  nextDate: '2031-01-15',
  path: 'direct',
  verified: false,
  ...over,
})
export const living = (food: number) => ({ food, transit: 2, allowance: 3 })

// ── two connections and a barrier (review 2, 3) ──
export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
/** Is some session waiting for an advisory lock? (the apply under test, held back by the write below) */
export async function waitBlocked(atLeast = 1) {
  for (let i = 0; i < 100; i++) {
    const [r] =
      await sqlClient`select count(*)::int as n from pg_locks where locktype = 'advisory' and not granted`
    if ((r as { n: number }).n >= atLeast) return true
    await sleep(50)
  }
  return false
}
/** An ordinary write (the screen's path) that stays open, holding what it locked, until release(). */
export async function holdWrite(uid: string, op: Op) {
  let release!: () => void
  const gate = new Promise<void>((r) => {
    release = r
  })
  let held!: () => void
  const heldP = new Promise<void>((r) => {
    held = r
  })
  const done = asUser(uid, async (q) => {
    await applyOps(
      q,
      uid,
      new Recorder(q, uid, { kind: 'user', id: uid }, { method: 'PUT', path: '/api/test' }),
      [parseOp(op, 0)],
    )
    held()
    await gate
  })
  await heldP
  return { release, done }
}

export const made: string[] = []
export async function newUser(tag: string) {
  const id = randomUUID()
  await db.insert(a.user).values({
    id,
    email: `p9-${tag}-${id}@example.com`,
    name: `P9 ${tag}`,
    emailVerified: true,
    status: 'active',
    admission: 'admin',
  })
  made.push(id)
  return id
}
export async function newKey(
  uid: string,
  name: string,
  confirm: 'ui' | 'chat',
  write = true,
): Promise<KeyInfo> {
  const id = randomBytes(12).toString('hex')
  const raw = `allot_${randomBytes(16).toString('hex')}`
  await sqlClient`insert into apikey (id, config_id, name, start, reference_id, prefix, key, enabled, rate_limit_enabled, rate_limit_time_window, rate_limit_max, request_count, permissions, metadata, expires_at, created_at, updated_at)
    values (${id}, 'default', ${name}, ${raw.slice(0, 6)}, ${uid}, 'allot_', ${createHash('sha256').update(raw).digest('base64url')}, true, true, 60000, 120, 0,
      ${write ? '{"mcp":["read","write"]}' : '{"mcp":["read"]}'}, ${JSON.stringify({ confirm })}, ${new Date(Date.now() + 30 * 86_400_000).toISOString()}, now(), now())`
  return { id, name, confirm }
}
export const state = (uid: string) => asUser(uid, (q) => readState(q, uid))
export const counts = (uid: string) =>
  asUser(uid, async (q) => ({
    sets: (await q.select().from(t.changeSet).where(eq(t.changeSet.userId, uid))).length,
    props: (await q.select().from(t.mcpProposal).where(eq(t.mcpProposal.userId, uid))).length,
  }))
export const { userId: _u, seq: _s, id: _i, ...none } = {} as Record<string, never>
void none
