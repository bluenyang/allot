import { eq } from 'drizzle-orm'

import { Recorder } from '../../../apps/api/src/changes'
import { sqlClient } from '../../../apps/api/src/db/client'
import * as t from '../../../apps/api/src/db/schema'
import { asUser } from '../../../apps/api/src/db/scope'
import { applyOps } from '../../../apps/api/src/ops'
import {
  propose,
  applyProposal,
  rejectProposal,
  getProposal,
  listProposals,
} from '../../../apps/api/src/proposals'
import { type Shared, ok, code, sub, living, state, counts } from './context'

export async function revertIsolation(S: Shared) {
  const { A, kChat, kUi, B, kB } = S

  // ── V-8: a revert is proposed and applied like any change ──
  const before8 = JSON.stringify(await state(A))
  const p8 = await propose(A, kChat, {
    changes: [
      { resource: 'subscriptions', action: 'create', data: sub('v8-sub') },
      { resource: 'living', action: 'update', data: living(300_000) },
    ],
  })
  const ap8 = await applyProposal(A, p8.id, { kind: 'key', keyId: kChat.id })
  ok(JSON.stringify(await state(A)) !== before8, 'the change set changed the data')
  const r8 = await propose(A, kChat, { revertOf: ap8.changeSetId! })
  ok(
    r8.revertOf === ap8.changeSetId && (r8.preview as { rows: unknown[] }).rows.length === 2,
    'a revert proposal has the rows it would undo',
  )
  const rr = await applyProposal(A, r8.id, { kind: 'key', keyId: kChat.id })
  ok(JSON.stringify(await state(A)) === before8, 'after the revert the data is as before')
  const rset = (
    await asUser(A, (q) => q.select().from(t.changeSet).where(eq(t.changeSet.id, rr.changeSetId!)))
  )[0]!
  ok(
    rset.revertOf === ap8.changeSetId && rset.actorKind === 'api_key' && rset.proposalId === r8.id,
    'the revert set records revert_of and the proposal',
  )
  ok(
    (await code(propose(A, kChat, { revertOf: ap8.changeSetId! }))) === 'conflict',
    'reverting it again is refused',
  )
  ok(
    (await code(propose(A, kChat, { revertOf: 'nope' }))) === 'not_found',
    'an unknown change set is refused',
  )

  // ── review 1: an AI may revert only what it may change (spec 009 S-2) ──
  const direct = async (
    ops: {
      resource: string
      action: 'create' | 'update' | 'delete'
      id?: string
      data?: unknown
    }[],
  ) => {
    // written like the screen would (no AI allowlist), as one change set
    let setId: string | null = null
    await asUser(A, async (q) => {
      const rec = new Recorder(q, A, { kind: 'user', id: A }, { method: 'POST', path: '/api/x' })
      await applyOps(q, A, rec, ops)
      setId = rec.id
    })
    return setId!
  }
  const excluded: [string, { resource: string; action: 'create'; data: unknown }][] = [
    [
      'debts',
      {
        resource: 'debts',
        action: 'create',
        data: { name: 'rv-debt', principal: 1, rate: '', method: '', plan: '' },
      },
    ],
    [
      'holiday sets',
      {
        resource: 'holiday-sets',
        action: 'create',
        data: {
          name: 'rv-hol',
          enabled: true,
          builtin: null,
          rules: [{ name: 'h', rdate: ['2031-05-05'] }],
        },
      },
    ],
  ]
  for (const [label, op] of excluded) {
    const sid = await direct([op])
    ok(
      (await code(propose(A, kChat, { revertOf: sid }))) === 'rule',
      `reverting a change set of ${label} is refused when proposing`,
    )
  }
  const prefSet = await direct([
    {
      resource: 'preferences',
      action: 'update',
      data: {
        themeMode: 'dark',
        primary: null,
        accent: null,
        radius: 'base',
        density: 'base',
        dateFormat: 'iso',
        amountUnit: 'won',
        negative: 'minus',
      },
    },
  ])
  ok(
    (await code(propose(A, kChat, { revertOf: prefSet }))) === 'rule',
    'reverting a change set of display settings is refused',
  )
  const mixed = await direct([
    { resource: 'subscriptions', action: 'create', data: sub('rv-mixed') },
    excluded[0]![1],
  ])
  ok(
    (await code(propose(A, kChat, { revertOf: mixed }))) === 'rule',
    'a mixed change set is refused whole',
  )
  // the apply path checks too: a revert proposal stored before (planted as a row) is refused when applied
  const allowedSet = await direct([
    { resource: 'subscriptions', action: 'create', data: sub('rv-ok') },
  ])
  const planted = await propose(A, kUi, { revertOf: allowedSet })
  const stateMixed = JSON.stringify(await state(A))
  await asUser(A, (q) =>
    q.update(t.mcpProposal).set({ revertOf: mixed }).where(eq(t.mcpProposal.id, planted.id)),
  )
  ok(
    (await code(applyProposal(A, planted.id, { kind: 'user' }))) === 'rule' &&
      JSON.stringify(await state(A)) === stateMixed,
    'applying a revert of an excluded change set is refused and changes nothing',
  )
  await rejectProposal(A, planted.id)
  const okRevert = await propose(A, kUi, { revertOf: allowedSet })
  ok(
    (okRevert.preview as { rows: unknown[] }).rows.length === 1,
    'a change set of allowed tables can still be reverted',
  )
  await rejectProposal(A, okRevert.id)
  // spec 013 S-10: accounts, balance records, cards and living items are AI resources, so their change sets can be reverted too
  {
    const accSet = await direct([
      {
        resource: 'accounts',
        action: 'create',
        data: {
          name: 'rv-acc',
          role: '',
          inflow: '',
          outflow: '',
          group: 'saving',
          amount: 10_000,
          amounts: {},
        },
      },
    ])
    const acc = (await state(A)).accounts.find((x) => x.name === 'rv-acc')!
    const restSet = await direct([
      {
        resource: 'balances',
        action: 'create',
        data: { accountId: acc.id, date: '2031-01-01', amount: 1000 },
      },
      {
        resource: 'cards',
        action: 'create',
        data: { name: 'rv-card', last4: '', accountId: acc.id, billingDay: null },
      },
      {
        resource: 'living-items',
        action: 'create',
        data: { name: 'rv-item', kind: '', payMethod: '', amount: 1000, from: null, amounts: {} },
      },
    ])
    const r1 = await propose(A, kUi, { revertOf: restSet })
    ok(
      (r1.preview as { rows: { table: string }[] }).rows
        .map((r) => r.table)
        .sort()
        .join() === 'account_balance,card,living_item',
      'a change set of a balance record, a card and a living item can be reverted',
    )
    await applyProposal(A, r1.id, { kind: 'user' })
    const r2 = await propose(A, kUi, { revertOf: accSet })
    await applyProposal(A, r2.id, { kind: 'user' })
    const after = await state(A)
    ok(
      !after.accounts.some((x) => x.name === 'rv-acc') &&
        !after.cards.some((x) => x.name === 'rv-card') &&
        !after.livingItems.some((x) => x.name === 'rv-item') &&
        !after.balances.some((x) => x.accountId === acc.id),
      'reverting them through proposals removes the account, its balance record, the card and the living item',
    )
  }

  // ── V-9: another user's proposal and change set ──
  const pa = await propose(A, kUi, {
    changes: [{ resource: 'living', action: 'update', data: living(400_000) }],
  })
  // B's baseline is taken BEFORE the attempts (review 5)
  const sb0 = JSON.stringify(await state(B))
  const cb0 = await counts(B)
  ok((await code(getProposal(B, pa.id))) === 'not_found', "B cannot read A's proposal")
  ok(
    (await code(applyProposal(B, pa.id, { kind: 'user' }))) === 'not_found',
    "B cannot apply A's proposal",
  )
  ok((await code(rejectProposal(B, pa.id))) === 'not_found', "B cannot reject A's proposal")
  ok((await listProposals(B)).length === 0, "B's list holds none of A's")
  ok(
    (await code(propose(B, kB, { revertOf: ap8.changeSetId! }))) === 'not_found',
    "B cannot propose reverting A's change set",
  )
  ok(
    (await code(getProposal(A, pa.id, kChat.id))) === 'not_found',
    'a key sees only its own proposals',
  )
  ok(
    sb0 === JSON.stringify(await state(B)) &&
      JSON.stringify(cb0) === JSON.stringify(await counts(B)),
    "B's data, history and proposals were not touched by those attempts",
  )
  await rejectProposal(A, pa.id)

  // ── review 5: the table's row-level security is FORCEd, and holds for a role that owns it ──
  {
    const [cls] =
      await sqlClient`select relrowsecurity as on, relforcerowsecurity as forced from pg_class where relname = 'mcp_proposal'`
    ok(
      (cls as { on: boolean }).on === true && (cls as { forced: boolean }).forced === true,
      'mcp_proposal has row-level security enabled and forced',
    )
    const [cu] = await sqlClient`select current_user as name`
    await sqlClient`do $$ begin if not exists (select 1 from pg_roles where rolname = 'allot_rls_owner') then create role allot_rls_owner nologin nosuperuser nobypassrls; end if; end $$`
    await sqlClient.unsafe(`grant "${(cu as { name: string }).name}" to allot_rls_owner`)
    // a member of the owning role counts as the owner for RLS (without FORCE it would see every row); it has no BYPASSRLS
    const seen = await sqlClient.begin(async (tx) => {
      await tx`set local role allot_rls_owner`
      await tx`select set_config('app.user_id', ${B}, true)`
      const other = await tx`select count(*)::int as n from mcp_proposal where user_id = ${A}`
      const everything = await tx`select count(*)::int as n from mcp_proposal`
      await tx`select set_config('app.user_id', ${A}, true)`
      const own = await tx`select count(*)::int as n from mcp_proposal`
      return {
        other: (other[0] as { n: number }).n,
        everything: (everything[0] as { n: number }).n,
        own: (own[0] as { n: number }).n,
      }
    })
    ok(
      seen.other === 0 && seen.everything === 0 && seen.own > 0,
      `as a role that owns the table and has no BYPASSRLS: B sees ${seen.everything} rows of A's, A sees ${seen.own}`,
    )
  }

  // ── review 5: a stored operation that is invalid at apply time is refused (the apply validates again) ──
  {
    const stateBefore = JSON.stringify(await state(A))
    const pv = await propose(A, kUi, {
      changes: [{ resource: 'subscriptions', action: 'create', data: sub('planted') }],
    })
    await sqlClient`update mcp_proposal set ops = ${JSON.stringify([{ resource: 'subscriptions', action: 'create', data: { plan: 'p' } }])}::jsonb where id = ${pv.id}`
    ok(
      (await code(applyProposal(A, pv.id, { kind: 'user' }))) === 'invalid' &&
        JSON.stringify(await state(A)) === stateBefore,
      'a stored operation that no longer validates is refused and nothing is applied',
    )
    await sqlClient`update mcp_proposal set ops = ${JSON.stringify([{ resource: 'debts', action: 'create', data: { name: 'x', principal: 1, rate: '', method: '', plan: '' } }])}::jsonb where id = ${pv.id}`
    ok(
      (await code(applyProposal(A, pv.id, { kind: 'user' }))) === 'invalid' &&
        JSON.stringify(await state(A)) === stateBefore,
      'a stored operation on a resource the AI may not change is refused',
    )
    await rejectProposal(A, pv.id)
  }
}
