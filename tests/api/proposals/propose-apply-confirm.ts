import { ymOf, today } from '@allot/core/calc'
import { eq } from 'drizzle-orm'

import * as t from '../../../apps/api/src/db/schema'
import { asUser } from '../../../apps/api/src/db/scope'
import { overview } from '../../../apps/api/src/mcp/views'
import {
  propose,
  ProposalError,
  applyProposal,
  getProposal,
  rejectProposal,
} from '../../../apps/api/src/proposals'
import { type Shared, ok, code, sub, living, newUser, newKey, state, counts } from './context'

export async function proposeApplyConfirm(S: Shared) {
  const A = await newUser('a')
  const B = await newUser('b')
  const kChat = await newKey(A, 'chat-key', 'chat')
  const kUi = await newKey(A, 'ui-key', 'ui')
  const kB = await newKey(B, 'b-key', 'ui')

  // ── V-4: a proposal changes nothing, and carries row and month changes ──
  const s0 = JSON.stringify(await state(A))
  const c0 = await counts(A)
  const p1 = await propose(A, kChat, {
    changes: [
      { resource: 'subscriptions', action: 'create', data: sub('v4-sub') },
      { resource: 'living', action: 'update', data: living(100_000) },
    ],
    note: 'v4',
  })
  ok(
    p1.status === 'pending' && p1.confirm === 'chat' && p1.keyName === 'chat-key',
    'a proposal is stored pending with its key and method',
  )
  const pr = p1.preview as {
    rows: { table: string; op: string; before: unknown; after: Record<string, unknown> | null }[]
    months: { month: string; transferKrw: { before: number; after: number } }[]
  }
  // a fresh user has no living items: the old living resource makes the three coded ones (spec 013 S-2)
  ok(
    pr.rows.length === 4 &&
      pr.rows.some((r) => r.table === 'subscription' && r.op === 'insert') &&
      pr.rows.filter((r) => r.table === 'living_item' && r.op === 'insert').length === 3,
    'the preview has the row changes',
  )
  ok(
    pr.months.length === 2 && pr.months[0]!.month === ymOf(today()),
    'the preview has this month and the next',
  )
  ok(JSON.stringify(await state(A)) === s0, 'the data is unchanged after proposing')
  const c1 = await counts(A)
  ok(
    c1.sets === c0.sets && c1.props === c0.props + 1,
    'no change set was written, one proposal was',
  )
  ok(
    new Date(p1.expiresAt).getTime() - Date.now() <= 15 * 60_000 + 5000 &&
      new Date(p1.expiresAt).getTime() - Date.now() > 14 * 60_000,
    'a chat proposal lives 15 minutes',
  )

  const bad = await code(
    propose(A, kChat, {
      changes: [
        {
          resource: 'phases',
          action: 'create',
          data: { label: 'P', name: 'x', from: '2031-01', to: '2031-06', amounts: {} },
        },
        {
          resource: 'phases',
          action: 'create',
          data: { label: 'P', name: 'y', from: '2031-03', to: null, amounts: {} },
        },
      ],
    }),
  )
  ok(bad === 'rule', `an overlapping phase is refused with its reason → ${bad}`)
  try {
    await propose(A, kChat, {
      changes: [
        {
          resource: 'phases',
          action: 'create',
          data: { label: 'P', name: 'x', from: '2031-01', to: '2031-06', amounts: {} },
        },
        {
          resource: 'phases',
          action: 'create',
          data: { label: 'P', name: 'y', from: '2031-03', to: null, amounts: {} },
        },
      ],
    })
  } catch (e) {
    ok(
      e instanceof ProposalError && e.index === 1 && /overlap|Overlap|겹/.test(e.message),
      `the reason names the change (${(e as Error).message})`,
    )
  }
  ok((await counts(A)).props === c1.props, 'a refused proposal is not stored')
  ok(
    (await code(
      propose(A, kChat, {
        changes: Array.from({ length: 21 }, (_, i) => ({
          resource: 'events',
          action: 'create',
          data: { when: '2031-01', kind: 'k', title: `e${i}`, state: 'todo' },
        })),
      }),
    )) === 'invalid',
    '21 changes are refused',
  )
  ok((await code(propose(A, kChat, { changes: [] }))) === 'invalid', 'no changes are refused')
  ok(
    (await code(
      propose(A, kChat, {
        changes: [
          {
            resource: 'debts',
            action: 'create',
            data: { name: 'x', principal: 1, rate: '', method: '', plan: '' },
          },
        ],
      }),
    )) === 'invalid',
    'debts are not for an AI',
  )

  // ── V-5: applying gives the preview's "after", as one change set by the key ──
  const sub2 = await code(applyProposal(A, p1.id, { kind: 'key', keyId: kUi.id }))
  ok(sub2 === 'not_found', `another key cannot apply it → ${sub2}`)
  const done = await applyProposal(A, p1.id, { kind: 'key', keyId: kChat.id })
  const s1 = await state(A)
  const made1 = s1.subscriptions.find((x) => x.name === 'v4-sub')
  const rowAfter = pr.rows.find((r) => r.table === 'subscription')!.after!
  const { id: _pid, ...previewSub } = rowAfter
  const { id: _rid, ...realSub } = made1 as Record<string, unknown>
  const norm = (r: Record<string, unknown>) =>
    JSON.stringify(
      Object.entries(r)
        .filter(([, v]) => v !== null)
        .sort(([x], [y]) => (x < y ? -1 : 1)),
    )
  ok(!!made1 && norm(previewSub) === norm(realSub), 'the applied row is the preview row')
  ok(s1.living.food === 100_000, 'the single-row change was applied')
  const ym = ymOf(today())
  const real = overview(s1 as never, ym)
  ok(
    real.subscriptionTransfer.transferKrw === pr.months[0]!.transferKrw.after,
    `this month's transfer: preview after ${pr.months[0]!.transferKrw.after} = real ${real.subscriptionTransfer.transferKrw}`,
  )
  const set = (
    await asUser(A, (q) =>
      q.select().from(t.changeSet).where(eq(t.changeSet.id, done.changeSetId!)),
    )
  )[0]!
  ok(
    set.actorKind === 'api_key' &&
      set.actorId === kChat.id &&
      set.actorLabel === 'chat-key' &&
      set.proposalId === p1.id,
    'one change set: api_key, key id, key name, proposal id',
  )
  ok((await counts(A)).sets === c1.sets + 1, 'exactly one set')
  const got = await getProposal(A, p1.id)
  ok(
    got.status === 'applied' && got.decidedBy === 'key' && got.changeSetId === done.changeSetId,
    'the proposal is applied by the key',
  )
  ok(
    (await code(applyProposal(A, p1.id, { kind: 'key', keyId: kChat.id }))) === 'not_pending',
    'applying twice is refused (not_pending)',
  )

  ok(
    (await code(
      propose(A, kChat, {
        changes: [{ resource: 'living', action: 'update', data: living(100_000) }],
      }),
    )) === 'invalid',
    'a proposal that changes nothing is refused',
  )

  // ── V-6: a screen-confirm proposal is not applied by the key; the user applies or rejects it ──
  const p2 = await propose(A, kUi, {
    changes: [{ resource: 'subscriptions', action: 'create', data: sub('v6-sub') }],
  })
  ok(
    new Date(p2.expiresAt).getTime() - Date.now() > 23 * 3_600_000,
    'a screen proposal lives 24 hours',
  )
  ok(
    (await code(applyProposal(A, p2.id, { kind: 'key', keyId: kUi.id }))) === 'wrong_confirm',
    'the key cannot apply a screen-confirm proposal',
  )
  await applyProposal(A, p2.id, { kind: 'user' })
  ok(
    (await state(A)).subscriptions.some((x) => x.name === 'v6-sub') &&
      (await getProposal(A, p2.id)).decidedBy === 'user',
    'the user applies it',
  )
  const p3 = await propose(A, kUi, {
    changes: [{ resource: 'subscriptions', action: 'create', data: sub('v6-rej') }],
  })
  await rejectProposal(A, p3.id)
  ok(
    (await getProposal(A, p3.id)).status === 'rejected' &&
      (await code(applyProposal(A, p3.id, { kind: 'user' }))) === 'not_pending',
    'a rejected proposal cannot be applied',
  )
  ok(
    (await code(rejectProposal(A, p3.id))) === 'not_pending',
    'a handled proposal cannot be rejected',
  )
  Object.assign(S, { A, B, kChat, kUi, kB })
}
