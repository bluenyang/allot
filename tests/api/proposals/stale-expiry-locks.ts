import { eq } from 'drizzle-orm'

import { Recorder } from '../../../apps/api/src/changes'
import * as a from '../../../apps/api/src/db/auth-schema'
import { sqlClient, db } from '../../../apps/api/src/db/client'
import * as t from '../../../apps/api/src/db/schema'
import { asUser } from '../../../apps/api/src/db/scope'
import { ensureAdmin } from '../../../apps/api/src/db/seed'
import { applyOps, parseOp } from '../../../apps/api/src/ops'
import {
  propose,
  applyProposal,
  getProposal,
  listProposals,
  rejectProposal,
  MAX_PENDING,
  ProposalError,
} from '../../../apps/api/src/proposals'
import {
  type Shared,
  ok,
  code,
  sub,
  living,
  sleep,
  waitBlocked,
  holdWrite,
  newUser,
  newKey,
  state,
} from './context'

export async function staleExpiryLocks(S: Shared) {
  const { A, kUi } = S

  // ── V-7: stale, expired, revoked key, the pending cap ──
  const p4 = await propose(A, kUi, {
    changes: [{ resource: 'living', action: 'update', data: living(200_000) }],
  })
  await asUser(A, async (q) => {
    await applyOps(
      q,
      A,
      new Recorder(q, A, { kind: 'user', id: A }, { method: 'PUT', path: '/api/living' }),
      [parseOp({ resource: 'living', action: 'update', data: living(150_000) }, 0)],
    )
  })
  ok(
    (await code(applyProposal(A, p4.id, { kind: 'user' }))) === 'stale',
    'data changed after proposing → stale',
  )
  ok(
    (await getProposal(A, p4.id)).status === 'stale' && (await state(A)).living.food === 150_000,
    'the proposal is marked stale and nothing was applied',
  )
  const p5 = await propose(A, kUi, {
    changes: [{ resource: 'living', action: 'update', data: living(160_000) }],
  })
  await asUser(A, (q) =>
    q
      .update(t.mcpProposal)
      .set({ expiresAt: new Date(Date.now() - 1000).toISOString() })
      .where(eq(t.mcpProposal.id, p5.id)),
  )
  ok(
    (await code(applyProposal(A, p5.id, { kind: 'user' }))) === 'expired' &&
      (await getProposal(A, p5.id)).status === 'expired',
    'past its time → expired',
  )
  const kGone = await newKey(A, 'gone-key', 'ui')
  const p6 = await propose(A, kGone, {
    changes: [{ resource: 'living', action: 'update', data: living(170_000) }],
  })
  await sqlClient`delete from apikey where id = ${kGone.id}`
  ok(
    (await code(applyProposal(A, p6.id, { kind: 'user' }))) === 'key_unusable',
    'a revoked key: the screen cannot apply its proposal',
  )
  ok(
    (await getProposal(A, p6.id)).status === 'pending' &&
      (await listProposals(A, { status: 'pending' })).find((x) => x.id === p6.id)?.keyUsable ===
        false,
    'it stays pending and is marked as having no usable key',
  )
  const kRead = await newKey(A, 'read-only', 'ui', false)
  const p7 = await propose(A, kRead, {
    changes: [{ resource: 'living', action: 'update', data: living(180_000) }],
  })
  ok(
    (await code(applyProposal(A, p7.id, { kind: 'user' }))) === 'key_unusable',
    'a key without write scope: its proposal cannot be applied',
  )
  for (const p of [p6, p7]) await rejectProposal(A, p.id)
  const pend = (await listProposals(A, { status: 'pending' })).length
  for (let i = pend; i < MAX_PENDING; i++)
    await propose(A, kUi, {
      changes: [
        {
          resource: 'events',
          action: 'create',
          data: { when: '2031-01', kind: 'k', title: `cap${i}`, state: 'todo' },
        },
      ],
    })
  ok(
    (await code(
      propose(A, kUi, {
        changes: [
          {
            resource: 'events',
            action: 'create',
            data: { when: '2031-01', kind: 'k', title: 'cap-over', state: 'todo' },
          },
        ],
      }),
    )) === 'too_many',
    `the ${MAX_PENDING + 1}th pending proposal is refused`,
  )
  for (const p of await listProposals(A, { status: 'pending' })) await rejectProposal(A, p.id)

  // ── review 2: a write that commits while an apply waits makes the apply stale; it is not overwritten ──
  {
    const target = (await state(A)).subscriptions.find((x) => x.name === 'v6-sub')!
    const pp = await propose(A, kUi, {
      changes: [
        {
          resource: 'subscriptions',
          action: 'update',
          id: target.id,
          data: sub('v6-sub', { amount: 77_000 }),
        },
      ],
    })
    const w = await holdWrite(A, {
      resource: 'subscriptions',
      action: 'update',
      id: target.id,
      data: sub('v6-sub', { amount: 55_000 }),
    })
    const pending = code(applyProposal(A, pp.id, { kind: 'user' }))
    ok(
      await waitBlocked(),
      'the apply waits for the open write (ordinary writers take the data lock)',
    )
    w.release()
    await w.done
    ok((await pending) === 'stale', 'the apply ends stale after the write commits')
    const now = (await state(A)).subscriptions.find((x) => x.id === target.id)!
    ok(
      now.amount === 55_000 && (await getProposal(A, pp.id)).status === 'stale',
      "the screen's write is kept, not overwritten",
    )
  }

  // ── review 3: what is checked is checked after the wait for the lock ──
  {
    const waiting = async (
      tag: string,
      change: (keyId: string, proposalId: string) => Promise<void>,
    ) => {
      const k = await newKey(A, `wait-${tag}`, 'ui')
      const pp = await propose(A, k, {
        changes: [{ resource: 'living', action: 'update', data: living(910_000 + tag.length) }],
      })
      const w = await holdWrite(A, {
        resource: 'checks',
        action: 'create',
        data: { text: `hold-${tag}`, done: false },
      })
      const result = code(applyProposal(A, pp.id, { kind: 'user' }))
      const blocked = await waitBlocked()
      await change(k.id, pp.id)
      w.release()
      await w.done
      return { blocked, result: await result, pp }
    }
    const rk = await waiting('revoked', async (keyId) => {
      await sqlClient`delete from apikey where id = ${keyId}`
    })
    ok(
      rk.blocked && rk.result === 'key_unusable',
      `a key revoked while the apply waits: refused → ${rk.result}`,
    )
    const ex = await waiting('expired', async (_k, pid) => {
      await sqlClient`update mcp_proposal set expires_at = now() - interval '1 second' where id = ${pid}`
    })
    ok(
      ex.blocked &&
        ex.result === 'expired' &&
        (await getProposal(A, ex.pp.id)).status === 'expired',
      `a proposal that expires while the apply waits: refused → ${ex.result}`,
    )
    const kx = await waiting('keyexp', async (keyId) => {
      await sqlClient`update apikey set expires_at = now() - interval '1 second' where id = ${keyId}`
    })
    ok(
      kx.blocked && kx.result === 'key_unusable',
      `a key that expires while the apply waits: refused → ${kx.result}`,
    )
    const nw = await waiting('nowrite', async (keyId) => {
      await sqlClient`update apikey set permissions = '{"mcp":["read"]}' where id = ${keyId}`
    })
    ok(
      nw.blocked && nw.result === 'key_unusable',
      `a key that loses write while the apply waits: refused → ${nw.result}`,
    )
    let banned: Awaited<ReturnType<typeof waiting>>
    try {
      banned = await waiting('banned', async () => {
        await sqlClient`update "user" set status = 'pending' where id = ${A}`
      })
    } finally {
      await sqlClient`update "user" set status = 'active' where id = ${A}`
    }
    ok(
      banned.blocked && banned.result === 'key_unusable',
      `an account that is disabled while the apply waits: refused → ${banned.result}`,
    )
    for (const p of await listProposals(A, { status: 'pending' })) await rejectProposal(A, p.id)
  }

  // ── review 4: handled proposals never hide a pending one; they are paged ──
  {
    const old = await propose(A, kUi, {
      changes: [{ resource: 'living', action: 'update', data: living(920_000) }],
    })
    for (let i = 0; i < 105; i++) {
      await sqlClient`insert into mcp_proposal (user_id, id, key_id, key_name, confirm, ops, base_hash, preview, status, expires_at, created_at, decided_at)
        values (${A}, ${`bulk-${String(i).padStart(3, '0')}`}, 'k', 'bulk', 'ui', '[]'::jsonb, 'h', '{"rows":[],"months":[]}'::jsonb, 'rejected', now() + interval '1 day', now() + ${i + 1} * interval '1 second', now())`
    }
    ok(
      (await listProposals(A, { status: 'pending' })).some((x) => x.id === old.id),
      'a pending proposal is listed after 105 newer handled ones',
    )
    const page1 = await listProposals(A, { status: 'handled', limit: 100 })
    const last = page1[page1.length - 1]!
    const page2 = await listProposals(A, {
      status: 'handled',
      limit: 100,
      before: { at: last.createdAt, id: last.id },
    })
    ok(
      page1.length === 100 && page1.every((x) => x.status !== 'pending'),
      'the handled list is a page of 100, none of them pending',
    )
    ok(
      page2.length > 0 && page2.every((x) => !page1.some((y) => y.id === x.id)),
      'the next page continues after the last one shown, without repeats',
    )
    await rejectProposal(A, old.id)
  }

  // ── re-review: expiry is checked after the waits for the account and key rows, right before applying ──
  {
    const k = await newKey(A, 'hold-row', 'ui')
    const pp = await propose(A, k, {
      changes: [{ resource: 'living', action: 'update', data: living(930_000) }],
    })
    await sqlClient`update mcp_proposal set expires_at = now() + interval '2 seconds' where id = ${pp.id}`
    let release!: () => void
    const gate = new Promise<void>((r) => {
      release = r
    })
    let held!: () => void
    const heldP = new Promise<void>((r) => {
      held = r
    })
    // another connection holds the key's row (a key being changed) past the proposal's time
    const holder = sqlClient.begin(async (tx) => {
      await tx`select id from apikey where id = ${k.id} for update`
      held()
      await gate
    })
    await heldP
    const result = code(applyProposal(A, pp.id, { kind: 'user' }))
    await sleep(500)
    const [w] = await sqlClient`select count(*)::int as n from pg_locks where not granted`
    ok((w as { n: number }).n > 0, 'the apply waits for the key row')
    await sleep(2500) // past expires_at
    release()
    await holder
    ok(
      (await result) === 'expired' && (await getProposal(A, pp.id)).status === 'expired',
      'a proposal that expires while the apply waits for the key row: refused → expired',
    )
  }

  // ── re-review 1: seed account replacement and an apply for the same user do not deadlock ──
  {
    const D = await newUser('dest')
    const F = await newUser('from')
    const kD = await newKey(D, 'dest-key', 'ui')
    const [du] = await db.select({ email: a.user.email }).from(a.user).where(eq(a.user.id, D))
    const [fu] = await db.select({ email: a.user.email }).from(a.user).where(eq(a.user.id, F))
    const pp = await propose(D, kD, {
      changes: [{ resource: 'living', action: 'update', data: living(940_000) }],
    })
    const w = await holdWrite(D, {
      resource: 'checks',
      action: 'create',
      data: { text: 'hold-seed', done: false },
    })
    const applying = applyProposal(D, pp.id, { kind: 'user' }).then(
      () => 'ok',
      (e: unknown) => (e instanceof ProposalError ? e.code : `error:${(e as Error).message}`),
    )
    ok(await waitBlocked(1), 'the apply queues for the data lock')
    // the replacement queues behind it: first for the data locks (fixed), not after touching the account row (inverted)
    const replacing = ensureAdmin(du!.email, 'seed-pass-12345', fu!.email).then(
      () => 'ok',
      (e: unknown) => `error:${(e as Error).message}`,
    )
    ok(await waitBlocked(2), 'the replacement queues for the data locks too')
    w.release()
    await w.done
    const [applied, replaced] = await Promise.all([applying, replacing])
    ok(
      (applied === 'ok' || applied === 'stale') && replaced === 'ok',
      `both finish without a deadlock (apply ${applied}, replacement ${replaced})`,
    )
  }
}
