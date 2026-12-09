import { ok, settle } from '../lib/check.mjs'
import { cleanups, drop, mcp, A, tool, failedCall } from './context.mjs'

export async function writeLivingAccounts(S) {
  const { mjs, ymNow, W, wState, kChat, kUi, kRead, wId, pr2, sqlW } = S

  // ── spec 013 S-10: living items, accounts, cards, a balance record and a buffer use through the tools ──
  {
    const ym1 = mjs.addYm(ymNow, 1)
    const ym2 = mjs.addYm(ymNow, 2)
    const todayStr = mjs.ymd(mjs.today())
    const made13 = { spendings: [], cards: [], targets: [], 'living-items': [], accounts: [] }
    const drop13 = async () => {
      for (const r of ['spendings', 'cards', 'targets', 'living-items', 'accounts'])
        for (const id of made13[r].splice(0)) await drop(W, `/api/${r}/${id}`)
    }
    cleanups.push(drop13)
    const ACC_CMA = {
      name: 'E2E-mcp-cma',
      role: 'saving',
      inflow: '',
      outflow: '',
      bank: 'E2E Bank',
      last4: '1234',
      kind: 'CMA',
      group: 'saving',
      amount: 300_000,
      goal: 6_000_000,
      annualLimit: 20_000_000,
    }
    const ACC_PAY = {
      name: 'E2E-mcp-pay',
      role: 'card',
      inflow: '',
      outflow: '',
      buffer: 1_000_000,
    }
    const ITEM = {
      name: 'E2E-mcp-item',
      kind: 'food',
      payMethod: 'card',
      amount: 70_000,
      from: null,
      note: '',
      amounts: {},
    }
    // the accounts, the item and a living total target first (ids are server-assigned), then the card and the savings target that refer to them
    const st0 = await wState()
    // W-20 (S-34): a target sends to an account — the living target's account is made first (the new ones' ids are not known yet)
    const livAcc = (
      await W('POST', '/api/accounts', {
        name: 'E2E-mcp-living-acc',
        role: '',
        inflow: '',
        outflow: '',
      })
    ).json?.id
    if (livAcc) made13.accounts.push(livAcc)
    const livingBefore = mjs.livingAt(st0.livingItems ?? [], st0.phases, ymNow).sum
    const q1 = await tool(kChat.key, 'propose_changes', {
      note: 's10 accounts',
      changes: [
        { resource: 'accounts', action: 'create', data: ACC_CMA },
        { resource: 'accounts', action: 'create', data: ACC_PAY },
        { resource: 'living-items', action: 'create', data: ITEM },
        {
          resource: 'targets',
          action: 'create',
          data: { name: 'E2E-mcp-living', kind: 'living', note: '', accountId: livAcc ?? 'x' },
        },
      ],
    })
    ok(
      !failedCall(q1) &&
        q1.data.preview.rows.filter((r) => r.table === 'bank_account').length === 2 &&
        q1.data.preview.rows.some((r) => r.table === 'living_item'),
      `propose_changes: two accounts, a living item and a target (${(q1.text ?? '').slice(0, 100)})`,
    )
    const q1m = q1.data?.preview?.months?.[0]
    const q1l = q1m?.distribution?.find((r) => r.kind === 'living')
    ok(
      q1l?.amountKrw?.before === null &&
        q1l.amountKrw.after === livingBefore + 70_000 &&
        q1m.remainderKrw.before - q1m.remainderKrw.after === livingBefore + 70_000,
      `the preview: the living total (the items with the new one, ${q1l?.amountKrw?.after}) comes off this month's remainder (${q1m?.remainderKrw?.before} → ${q1m?.remainderKrw?.after})`,
    )
    const a1 = await tool(kChat.key, 'apply_proposal', { proposalId: q1.data?.proposalId })
    ok(!failedCall(a1), 'applied: the accounts and the living item')
    const st1 = await wState()
    const cma = st1.accounts.find((x) => x.name === 'E2E-mcp-cma')
    const pay = st1.accounts.find((x) => x.name === 'E2E-mcp-pay')
    const it = (st1.livingItems ?? []).find((x) => x.name === 'E2E-mcp-item')
    const lt = st1.targets.find((x) => x.name === 'E2E-mcp-living')
    for (const [r, x] of [
      ['accounts', cma],
      ['accounts', pay],
      ['living-items', it],
      ['targets', lt],
    ])
      if (x) made13[r].push(x.id)
    ok(
      !!cma &&
        !!pay &&
        !!it &&
        cma.use === 'saving' &&
        cma.amount === 300_000 &&
        cma.last4 === '1234' &&
        pay.buffer === 1_000_000,
      'the accounts and the item are in the data as proposed',
    )
    const q2 = await tool(kChat.key, 'propose_changes', {
      changes: [
        {
          resource: 'cards',
          action: 'create',
          data: { name: 'E2E-mcp-card', last4: '9876', accountId: pay?.id ?? 'x', billingDay: 12 },
        },
        {
          resource: 'targets',
          action: 'create',
          data: { name: 'E2E-mcp-saving', kind: 'saving', accountId: cma?.id ?? 'x' },
        }, // W-20 (S-34, S-25): on the CMA item account (was no account)
      ],
    })
    const a2 = failedCall(q2)
      ? q2
      : await tool(kChat.key, 'apply_proposal', { proposalId: q2.data.proposalId })
    ok(
      !failedCall(a2),
      `applied: the card paid from the pay account and the savings target (${(q2.text ?? '').slice(0, 100)})`,
    )
    const st2 = await wState()
    const card = (st2.cards ?? []).find((x) => x.name === 'E2E-mcp-card')
    const tgt = st2.targets.find((x) => x.name === 'E2E-mcp-saving')
    if (card) made13.cards.push(card.id)
    if (tgt) made13.targets.push(tgt.id)
    ok(
      card?.accountId === pay?.id && card?.billingDay === 12 && tgt?.kind === 'saving',
      'the card and the target are in the data',
    )

    // the two examples of the description: a CMA balance after a maturity payout, a mini PC bought by card from the buffer
    const round = (no, date) => ({ no, date, amount: 150_000, state: 'left', edited: false })
    const BUF = {
      name: 'E2E-mcp-minipc',
      note: '',
      category: 'etc',
      bought: `${ymNow}-02`,
      amount: 300_000,
      currency: 'KRW',
      fxRate: null,
      fxBuffer: null,
      how: 'buffer',
      payBy: 'card',
      count: 2,
      fee: 0,
      interval: null,
      cancelled: false,
      cardId: card?.id ?? 'x',
      refillFrom: `${ym1}-25`,
      rounds: [round(1, `${ym1}-25`), round(2, `${ym2}-25`)],
    }
    const noCard = await tool(kUi.key, 'propose_changes', {
      changes: [{ resource: 'spendings', action: 'create', data: { ...BUF, cardId: null } }],
    })
    ok(
      failedCall(noCard) && !/bufferNeedsCard/.test(noCard.text),
      `a buffer use without a card is refused, in English (${(noCard.error?.message ?? noCard.text).slice(0, 100)})`,
    )
    const s13 = JSON.stringify(await wState())
    const q3 = await tool(kUi.key, 'propose_changes', {
      note: 'maturity payout and a mini PC',
      changes: [
        {
          resource: 'balances',
          action: 'create',
          data: {
            accountId: cma?.id ?? 'x',
            date: `${ymNow}-01`,
            amount: 4_800_000,
            note: 'after the maturity payout',
          },
        },
        { resource: 'spendings', action: 'create', data: BUF },
      ],
    })
    const rows3 = q3.data?.preview?.rows ?? []
    ok(
      !failedCall(q3) &&
        rows3.some((r) => r.table === 'account_balance' && r.op === 'insert') &&
        rows3.some((r) => r.table === 'spending' && r.op === 'insert') &&
        rows3.filter((r) => r.table === 'spending_round').length === 2,
      `propose_changes: the balance record and the buffer use with its two refills (${rows3.map((r) => r.table)})`,
    )
    const [m3a, m3b] = q3.data?.preview?.months ?? []
    ok(
      m3a?.remainderKrw?.before === m3a?.remainderKrw?.after &&
        m3b?.month === ym1 &&
        m3b.remainderKrw.before - m3b.remainderKrw.after === 150_000,
      `the preview: nothing this month (the bill is paid from the buffer), next month's refill comes off the remainder (${m3b?.remainderKrw?.before} → ${m3b?.remainderKrw?.after})`,
    )
    ok(JSON.stringify(await wState()) === s13, 'proposing wrote nothing')
    const apply3 = await W('POST', `/api/proposals/${q3.data?.proposalId}/apply`)
    ok(
      apply3.status === 200 && typeof apply3.json?.changeSet === 'string',
      `the user confirms it on the screen → ${apply3.status}`,
    )
    const st3 = await wState()
    const sp13 = (st3.spendings ?? []).find((x) => x.name === 'E2E-mcp-minipc')
    if (sp13) made13.spendings.push(sp13.id)
    ok(
      sp13?.how === 'buffer' &&
        sp13.cardId === card?.id &&
        sp13.refillFrom === `${ym1}-25` &&
        sp13.rounds.length === 2 &&
        (st3.balances ?? []).some((b) => b.accountId === cma?.id && b.amount === 4_800_000),
      'the buffer use and the balance record are in the data',
    )

    // read back: get_budget and list_accounts with the functions the screens use
    const gb = (await tool(kRead.key, 'get_budget', {})).data
    const x = mjs.groupAt('saving', st3.accounts, st3.phases, st3.targets, st3.settings, ymNow)
    ok(
      gb?.saving?.mode === 'amount' &&
        gb.saving.target?.id === tgt?.id &&
        gb.saving.sumKrw === x.sum &&
        gb.saving.items.some(
          (i) =>
            i.accountId === cma?.id &&
            i.monthKrw === 300_000 &&
            i.last4 === '1234' &&
            i.goalKrw === 6_000_000,
        ),
      `get_budget: the savings menu with the CMA account sending 300,000 (sum ${gb?.saving?.sumKrw})`,
    )
    ok(
      gb?.living?.items?.some((i) => i.id === it?.id && i.monthKrw === 70_000) &&
        gb.living.sumKrw === mjs.livingAt(st3.livingItems, st3.phases, ymNow).sum &&
        gb.targets.find((t) => t.targetId === tgt?.id)?.amountKrw === x.sum,
      'get_budget: the living item, the living sum and the savings target value',
    )
    const la = (await tool(kRead.key, 'list_accounts', {})).data
    const lc = la?.accounts?.find((a) => a.id === cma?.id)
    const lp = la?.accounts?.find((a) => a.id === pay?.id)
    const none = new Set() // W's settings shift no date (every rule is none), so no holiday moves one
    const proj = mjs.projectAccount(
      st3.accounts.find((a) => a.id === cma?.id),
      st3,
      none,
      ymNow,
      12,
    )
    ok(
      !!lc &&
        lc.lastBalance?.amountKrw === 4_800_000 &&
        JSON.stringify(lc.projection) ===
          JSON.stringify(
            proj.map((r) => ({
              month: r.ym,
              inflowKrw: r.inflow,
              outflowKrw: r.outflow,
              endKrw: r.end,
            })),
          ),
      `list_accounts: the CMA account's last balance and its projection are calc.ts's (${lc?.projection?.[0]?.endKrw})`,
    )
    ok(
      lc?.goalMonth === mjs.addYm(ymNow, 3) &&
        lc.goalMonth ===
          mjs.goalMonth(
            st3.accounts.find((a) => a.id === cma?.id),
            st3,
            none,
          ),
      `list_accounts: the goal month is three transfers on (${lc?.goalMonth})`,
    )
    ok(
      lc?.year?.contributionKrw ===
        mjs.yearContribution(
          st3.accounts.find((a) => a.id === cma?.id),
          st3,
          none,
          new Date().getFullYear(),
        ) && lc.year.limitKrw === 20_000_000,
      `list_accounts: this year's contribution (${lc?.year?.contributionKrw}) against the limit`,
    )
    const g = mjs.bufferGauge(
      st3.accounts.find((a) => a.id === pay?.id),
      st3,
      todayStr,
    )
    ok(
      lp?.buffer?.bufferKrw === 1_000_000 &&
        lp.buffer.usedKrw === 300_000 &&
        lp.buffer.usedKrw === g.used &&
        lp.buffer.leftKrw === 700_000 &&
        lp.projection === null &&
        lp.cards.some((c) => c.id === card?.id && c.effectiveBillingDay === 12),
      `list_accounts: the pay account's buffer gauge (${JSON.stringify(lp?.buffer)}), no projection without a record, its card`,
    )
    ok(
      la?.cards?.some(
        (c) =>
          c.id === card?.id &&
          c.accountId === pay?.id &&
          c.account === 'E2E-mcp-pay' &&
          c.billingDay === 12,
      ),
      'list_accounts: the card with its paying account and billing day',
    )
    const ov1 = (await tool(kRead.key, 'get_overview', { month: ym1 })).data
    ok(
      ov1?.distribution?.remainderKrw === m3b?.remainderKrw?.after,
      "get_overview next month: the remainder is the preview's after",
    )

    // ── spec 013 S-14: a month adjustment of the savings target, this month only ──
    const sMa = JSON.stringify(await wState())
    const qa = await tool(kChat.key, 'propose_changes', {
      note: 'this month only',
      changes: [
        {
          resource: 'month-adjusts',
          action: 'create',
          data: { ym: ymNow, targetId: tgt?.id ?? 'x', amount: 100_000, reason: 'E2E once' },
        },
      ],
    })
    const [qaNow, qaNext] = qa.data?.preview?.months ?? []
    const qaRow = qaNow?.distribution?.find((r) => r.targetId === tgt?.id)
    ok(
      !failedCall(qa) &&
        (qa.data?.preview?.rows ?? []).some(
          (r) => r.table === 'month_adjust' && r.op === 'insert',
        ) &&
        qaRow?.amountKrw?.before === 300_000 &&
        qaRow.amountKrw.after === 100_000 &&
        qaNow.remainderKrw.after - qaNow.remainderKrw.before === 200_000 &&
        qaNext?.remainderKrw?.before === qaNext?.remainderKrw?.after,
      `propose_changes month-adjusts: this month the savings target 300,000 → 100,000 and the remainder 200,000 more, next month as before (${(qa.text ?? '').slice(0, 100)})`,
    )
    ok(JSON.stringify(await wState()) === sMa, 'proposing the adjustment wrote nothing')
    const aa = await tool(kChat.key, 'apply_proposal', { proposalId: qa.data?.proposalId })
    ok(!failedCall(aa), 'applied: the month adjustment')
    const stA = await wState()
    const ma = (stA.monthAdjusts ?? []).find(
      (xInner2) => xInner2.targetId === tgt?.id && xInner2.ym === ymNow,
    )
    ok(ma?.amount === 100_000 && ma.reason === 'E2E once', 'the month adjustment is in the data')
    const ovA = (await tool(kRead.key, 'get_overview', {})).data
    ok(
      ovA?.monthAdjusts?.some(
        (xInner) =>
          xInner.id === ma?.id &&
          xInner.amountKrw === 100_000 &&
          xInner.plannedKrw === 300_000 &&
          xInner.reason === 'E2E once',
      ) &&
        ovA.distribution.rows.find((r) => r.targetId === tgt?.id)?.amountKrw === 100_000 &&
        ovA.distribution.remainderKrw === mjs.monthMoney(stA, ymNow).dist.remainder,
      "get_overview: the adjustment with the amount it replaces, the target at 100,000 and the remainder monthMoney's",
    )
    const gbA = (await tool(kRead.key, 'get_budget', {})).data
    const gbN = (await tool(kRead.key, 'get_budget', { month: ym1 })).data
    ok(
      gbA?.saving?.targetKrw === 100_000 &&
        gbA.saving.sumKrw === 100_000 &&
        gbA.saving.adjustment?.amountKrw === 100_000 &&
        gbA.targets.find((t) => t.targetId === tgt?.id)?.amountKrw === 100_000 &&
        gbN?.saving?.targetKrw === 300_000 &&
        gbN.saving.adjustment === null &&
        (gbN.monthAdjusts ?? []).length === 0,
      'get_budget: this month the target gets the adjustment, spread over its items (review rc2-1 F-2), next month 300,000 again',
    )
    const delA = await W('DELETE', `/api/month-adjusts/${ma?.id}`)
    ok(
      delA.status === 204 && JSON.stringify(await wState()) === sMa,
      `deleting the adjustment → ${delA.status}, the data as before it`,
    )

    // the user reverts it in the change history: no balance record, no spending, the data as before
    const rv13 = await W('POST', `/api/changes/${apply3.json?.changeSet}/revert`)
    ok(
      rv13.status === 200 && JSON.stringify(await wState()) === s13,
      `reverting the confirmed proposal → ${rv13.status}, the data as before`,
    )
    made13.spendings.splice(0)
    const la2 = (await tool(kRead.key, 'list_accounts', {})).data
    ok(
      la2?.accounts?.find((a) => a.id === cma?.id)?.projection === null &&
        la2.accounts.find((a) => a.id === pay?.id)?.buffer?.usedKrw === 0,
      'list_accounts after the revert: no record, no buffer used',
    )
    await drop13()
    settle() // a delete that threw in drop13 stops the run here, after every delete was tried
    const st4 = await wState()
    ok(
      !st4.accounts.some((a) => a.name.startsWith('E2E-mcp-')) &&
        !(st4.cards ?? []).some((c) => c.name.startsWith('E2E-mcp-')) &&
        !(st4.livingItems ?? []).some((i) => i.name.startsWith('E2E-mcp-')) &&
        !st4.targets.some((t) => t.name.startsWith('E2E-mcp-')),
      'the accounts, card, living item and target made here are gone',
    )
  }

  // ── revoked key ──
  const dead = await W('DELETE', `/api/keys/${kChat.id}`)
  ok(
    dead.status === 204 && (await mcp(A, kChat.key)).status === 401,
    'a revoked key is 401 at the endpoint',
  )
  console.log(`INFO ${JSON.stringify({ wId, keyUi: kUi.id, proposalUi: pr2.data.proposalId })}`)
  await sqlW.end()
}
