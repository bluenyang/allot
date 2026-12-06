import { ok } from '../lib/check.mjs'
import { BODY, A, made } from './context.mjs'
import { payAnswersRefused } from './pay-answers-refused.mjs'
import { payRevertDelete } from './pay-revert-delete.mjs'
import { payWays } from './pay-ways.mjs'

export async function pay(S) {
  const { V, vCard, vid, emailV } = S

  // ── pay: how a subscription is paid (W-7) ──
  const vAcc = await V('POST', '/api/accounts', {
    name: 'RC1 V account',
    role: '',
    inflow: '',
    outflow: '',
  })
  ok(vAcc.status === 201, `V makes an account → ${vAcc.status}`)
  {
    Object.assign(S, { vAcc })
    await payWays(S)
    await payAnswersRefused(S)
    await payRevertDelete(S)
  }

  // an account whose basis is a card can be deleted (the settings row goes before the card), also with subscriptions
  // that are paid with its card and from its account (they go before both)
  const vSubs = [
    await V('POST', '/api/subscriptions', {
      name: 'RC1 V sub',
      category: 'tool',
      plan: '',
      amount: 1_000,
      currency: 'KRW',
      vat: 0,
      cycle: 'monthly',
      status: 'active',
      nextDate: '2031-02-10',
      path: 'direct',
      verified: false,
      cardId: vCard.json.id,
    }),
    await V('POST', '/api/subscriptions', {
      name: 'RC1 V sub 2',
      category: 'tool',
      plan: '',
      amount: 1_000,
      currency: 'KRW',
      vat: 0,
      cycle: 'monthly',
      status: 'active',
      nextDate: '2031-02-10',
      path: 'direct',
      verified: false,
      accountId: vAcc.json.id,
    }),
  ]
  ok(
    vSubs.every((r) => r.status === 201) &&
      vSubs[0].json.cardId === vCard.json.id &&
      vSubs[1].json.accountId === vAcc.json.id,
    `V has a subscription paid with its card and one paid from its account → ${vSubs.map((r) => r.status)}`,
  )
  ok(
    (
      await V('PUT', '/api/settings', {
        ...BODY,
        monthBasis: 'card',
        monthBasisCardId: vCard.json.id,
      })
    ).status === 200,
    'V counts its month by its card',
  )
  const delV = await A('DELETE', `/api/admin/users/${vid}`, { confirmEmail: emailV })
  ok(delV.status === 204, `the admin deletes V, whose basis is a card → ${delV.status}`)
  made.splice(
    made.findIndex((u) => u.id === vid),
    1,
  )
}
