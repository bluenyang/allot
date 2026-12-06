import { ok } from '../lib/check.mjs'
import { U, state, accBody } from './context.mjs'

export async function targetsPart() {
  const acc = (await U('POST', '/api/accounts', accBody('W20 target acc'))).json.id
  const before = JSON.stringify((await state()).targets)
  const none = await U('POST', '/api/targets', {
    name: 'W20 none',
    kind: 'fixed',
    amountMode: 'amount',
  })
  ok(
    none.status === 400 && /통장|account/.test(none.json?.error ?? ''),
    `POST a target with no account → ${none.status} ${none.json?.error ?? ''}`,
  )
  const nul = await U('POST', '/api/targets', {
    name: 'W20 rest',
    kind: 'remainder',
    accountId: null,
  })
  ok(nul.status === 400, `POST the remainder target with accountId null → ${nul.status}`)
  const good = await U('POST', '/api/targets', {
    name: 'W20 fixed',
    kind: 'fixed',
    accountId: acc,
    amountMode: 'amount',
  })
  ok(good.status === 201, `a target with an account is taken → ${good.status}`)
  const keep = await U('PUT', `/api/targets/${good.json.id}`, {
    name: 'W20 fixed 2',
    kind: 'fixed',
    amountMode: 'amount',
  })
  ok(
    keep.status === 200 && keep.json.accountId === acc,
    `PUT that leaves accountId out keeps it → ${keep.status}`,
  )
  const clear = await U('PUT', `/api/targets/${good.json.id}`, {
    name: 'W20 fixed 2',
    kind: 'fixed',
    accountId: null,
    amountMode: 'amount',
  })
  ok(clear.status === 400, `PUT that clears the account → ${clear.status}`)
  const batch = await U('POST', '/api/batch', {
    ops: [
      {
        resource: 'targets',
        action: 'create',
        data: { name: 'W20 b', kind: 'fixed', amountMode: 'amount' },
      },
    ],
  })
  ok(batch.status === 400, `a batch with a target with no account → ${batch.status}`)
  const after = (await state()).targets
  ok(
    after.length === JSON.parse(before).length + 1 &&
      after.some((x) => x.id === good.json.id && x.name === 'W20 fixed 2'),
    'only the target with an account was saved',
  )
}
