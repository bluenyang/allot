// spec 019 V-10: made-up data shaped like a real user's, for the task E2E (flow-tasks.spec.ts) and the screen shots of
// the tasks. Every name starts with the run's mark (E2E-…, so scripts/test-server/cleanup.mjs also finds it):
// - a salary account that is the account the salary comes into; the net pay 5,000,000;
// - seven fixed targets with other amounts in two phases (this month's phase and one from next month), among them a
//   saving target with nothing this month (적금: 0 now, 300,000 from next month) and one kept in the salary account
//   (남기는 돈);
// - a hub account (생활 통장) whose target sends 나가는 만큼, and a housing-subscription account (주택청약) that the
//   task E2E sends to from the hub (the screen shots make that transfer here);
// - a subscription paid from the hub account.
// The seed's open phase is cut at this month and given these amounts; `drop` puts it and the settings back and deletes
// every row made here.
import type { APIRequestContext } from '@playwright/test'

export interface TaskData {
  mark: string
  acc: Record<'salary' | 'hub' | 'house' | 'rent' | 'trip' | 'emg' | 'car' | 'gift' | 'save', string>
  tg: Record<'rent' | 'hub' | 'trip' | 'emg' | 'car' | 'gift' | 'save' | 'keep', string>
  names: { acc: Record<string, string>; tg: Record<string, string> }
  phase: { now: string; next: string }
  sub: string
  ym: string
  nextYm: string
  prevYm: string
  /** puts everything back; `request` = a request context of the caller's (Playwright gives each hook its own) */
  drop: (request?: APIRequestContext) => Promise<void>
}

type Phase = { id: string; label: string; name: string; from: string; to: string | null; amounts: Record<string, number>; note?: string }

const ymOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`

export async function makeTaskData(request: APIRequestContext, base: string, mark: string, o: { houseTransfer?: boolean } = {}): Promise<TaskData> {
  let req = request
  const call = async (method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, data?: unknown) => {
    const r = await req.fetch(path, { method, data, headers: { origin: base } })
    const json = await r.json().catch(() => null)
    if (r.status() >= 400) throw new Error(`${method} ${path} → ${r.status()} ${JSON.stringify(json)}`)
    return json
  }
  const st = await call('GET', '/api/state')
  const settings = { ...st.settings }
  const now = new Date()
  const ym = ymOf(now)
  const nextYm = ymOf(new Date(now.getFullYear(), now.getMonth() + 1, 1))
  const prevYm = ymOf(new Date(now.getFullYear(), now.getMonth() - 1, 1))
  const seedPhase: Phase | undefined = (st.phases as Phase[]).find((p) => p.from <= ym && (p.to === null || p.to >= ym))
  if (!seedPhase) throw new Error('no phase covers this month (run scripts/test-server/seed.mjs)')
  const later: Phase[] = (st.phases as Phase[]).filter((p) => p.id !== seedPhase.id && p.from > ym)
  if (later.length) throw new Error(`a phase after this month is there already: ${later.map((p) => p.name).join(', ')}`)

  const madeAcc: string[] = []
  const madeTg: string[] = []
  const madeXf: string[] = []
  let sub = ''
  let nextPhase = ''
  const accNames = { salary: '급여 통장', hub: '생활 통장', house: '주택청약', rent: '월세 통장', trip: '여행 통장', emg: '비상금 통장', car: '자동차 통장', gift: '경조사 통장', save: '적금 통장' }
  const acc = {} as TaskData['acc']
  const names: TaskData['names'] = { acc: {}, tg: {} }
  for (const [k, n] of Object.entries(accNames)) {
    const name = `${mark} ${n}`
    const r = await call('POST', '/api/accounts', { name, role: '', inflow: '', outflow: '', bank: k === 'house' ? '○○은행' : '△△은행' })
    acc[k as keyof TaskData['acc']] = r.id
    names.acc[k] = name
    madeAcc.push(r.id)
  }
  const tgDefs: [keyof TaskData['tg'], string, string, ('amount' | 'outgo')?][] = [
    ['rent', '월세', 'rent'], ['hub', '생활 통장으로', 'hub', 'outgo'], ['trip', '여행', 'trip'], ['emg', '비상금', 'emg'],
    ['car', '자동차', 'car'], ['gift', '경조사', 'gift'], ['save', '적금', 'save'], ['keep', '남기는 돈', 'salary'],
  ]
  const tg = {} as TaskData['tg']
  for (const [k, n, a, mode] of tgDefs) {
    const name = `${mark} ${n}`
    const r = await call('POST', '/api/targets', { name, kind: 'fixed', accountId: acc[a as keyof TaskData['acc']], amountMode: mode ?? 'amount' })
    tg[k] = r.id
    names.tg[k] = name
    madeTg.push(r.id)
  }
  const nowAmounts = { [tg.rent]: 700_000, [tg.hub]: 0, [tg.trip]: 150_000, [tg.emg]: 200_000, [tg.car]: 120_000, [tg.gift]: 50_000, [tg.save]: 0, [tg.keep]: 300_000 }
  const nextAmounts = { [tg.rent]: 750_000, [tg.hub]: 0, [tg.trip]: 100_000, [tg.emg]: 250_000, [tg.car]: 130_000, [tg.gift]: 60_000, [tg.save]: 300_000, [tg.keep]: 200_000 }
  const { id: seedId, ...seedBody } = seedPhase
  const drop = async (other?: APIRequestContext) => {
    if (other) req = other
    const errs: string[] = []
    const tryIt = async (f: () => Promise<unknown>) => { try { await f() } catch (e) { errs.push((e as Error).message) } }
    if (nextPhase) await tryIt(() => call('DELETE', `/api/phases/${nextPhase}`))
    await tryIt(() => call('PUT', `/api/phases/${seedId}`, seedBody))
    await tryIt(() => call('PUT', '/api/settings', settings))
    if (sub) await tryIt(() => call('DELETE', `/api/subscriptions/${sub}`))
    const now2 = await call('GET', '/api/state')
    for (const x of now2.transfers as { id: string; name: string }[]) if (x.name.startsWith(mark) || madeXf.includes(x.id)) await tryIt(() => call('DELETE', `/api/transfers/${x.id}`))
    for (const x of now2.targets as { id: string; name: string }[]) if (x.name.startsWith(mark)) await tryIt(() => call('DELETE', `/api/targets/${x.id}`))
    for (const x of now2.accounts as { id: string; name: string }[]) if (x.name.startsWith(mark)) await tryIt(() => call('DELETE', `/api/accounts/${x.id}`))
    if (errs.length) throw new Error(`clean-up: ${errs.join(' · ')}`)
  }
  try {
    await call('PUT', `/api/phases/${seedId}`, { ...seedBody, to: ym, amounts: { ...seedPhase.amounts, ...nowAmounts } })
    const np = await call('POST', '/api/phases', { label: '', name: `${mark} 적금 시작`, from: nextYm, to: null, amounts: { ...seedPhase.amounts, ...nextAmounts }, note: '' })
    nextPhase = np.id
    await call('PUT', '/api/settings', { ...settings, netPay: 5_000_000, payAccountId: acc.salary })
    const s = await call('POST', '/api/subscriptions', {
      name: `${mark} 영상`, plan: '기본', amount: 13_000, currency: 'KRW', vat: 0, cycle: 'monthly', status: 'active', category: 'content',
      nextDate: `${ym}-03`, path: 'direct', verified: false, accountId: acc.hub,
    })
    sub = s.id
    if (o.houseTransfer) {
      const x = await call('POST', '/api/transfers', { name: `${mark} 청약 넣기`, fromAccountId: acc.hub, toAccountId: acc.house, amount: 100_000, day: 27, fromYm: ym, stopYm: null })
      madeXf.push(x.id)
    }
  } catch (e) {
    await drop().catch(() => undefined)
    throw e
  }
  return { mark, acc, tg, names, phase: { now: seedId, next: nextPhase }, sub, ym, nextYm, prevYm, drop }
}
