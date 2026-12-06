import { Hono } from 'hono'

import { logAdmin } from '../admin'
import { loadKeyPolicy, saveNoExpiry } from '../api-key-policy'
import type { AppEnv } from '../app-env'
import { body } from '../body'
import { msg } from '../messages'
import { oauthPolicy, oauthPossible, saveOAuthEnabled, type OAuthPolicy } from '../oauth'
import { listLocks, loadPasswordPolicy, savePasswordPolicy, unlock } from '../password-policy'
import { failureKey } from '../password-rules'
import * as v from '../validation'
import { uidOf } from './common'

export const policyRoutes = new Hono<AppEnv>()

// API key expiry policy (spec 008 S-3): "may a key have no expiry date". env locks it.
policyRoutes.get('/api-keys', async (c) => {
  const p = await loadKeyPolicy()
  return c.json({ noExpiry: p.noExpiry, source: p.source, locked: p.source === 'env' })
})

policyRoutes.put('/api-keys', body(v.keyPolicy), async (c) => {
  const cur = await loadKeyPolicy()
  if (cur.source === 'env') return c.json({ error: msg(c, 'envLocked') }, 409)
  const { noExpiry } = c.req.valid('json')
  const capped = await saveNoExpiry(noExpiry, uidOf(c))
  logAdmin(uidOf(c), `api-keys noExpiry=${noExpiry} capped=${capped}`, 'api_keys')
  const p = await loadKeyPolicy()
  return c.json({ noExpiry: p.noExpiry, source: p.source, locked: p.source === 'env', capped })
})

// External app connections (spec 015 S-10): off by default; env locks it. `possible` is false when BETTER_AUTH_URL
// is neither https nor http on localhost: the switch can be stored, but OAuth stays unavailable.
const oauthView = (p: OAuthPolicy) => ({
  enabled: p.enabled,
  source: p.source,
  locked: p.source === 'env',
  possible: oauthPossible(),
})
policyRoutes.get('/oauth', (c) => c.json(oauthView(oauthPolicy())))

policyRoutes.put('/oauth', body(v.oauthSwitch), async (c) => {
  if (oauthPolicy().source === 'env') return c.json({ error: msg(c, 'envLocked') }, 409)
  const { enabled } = c.req.valid('json')
  const p = await saveOAuthEnabled(enabled, uidOf(c))
  logAdmin(uidOf(c), `oauth enabled=${enabled}`, 'oauth')
  return c.json(oauthView(p))
})

// Password policy (spec 013 S-24, S-26, A-37). No env lock: it lives in the database only.
policyRoutes.get('/password-policy', async (c) => c.json(await loadPasswordPolicy()))

policyRoutes.put('/password-policy', body(v.passwordPolicy), async (c) => {
  const p = c.req.valid('json')
  await savePasswordPolicy(p, uidOf(c))
  logAdmin(
    uidOf(c),
    `password-policy minLength=${p.minLength} lockout=${p.lockout.enabled ? `${p.lockout.attempts}x/${p.lockout.minutes}m` : 'off'}`,
    'password',
  )
  return c.json(await loadPasswordPolicy())
})

policyRoutes.get('/login-locks', async (c) => c.json({ locks: await listLocks() }))

policyRoutes.delete('/login-locks/:email', async (c) => {
  const email = failureKey(c.req.param('email'))
  if (!email || !(await unlock(email))) return c.json({ error: msg(c, 'lockMissing') }, 404)
  // The email may belong to no account and is not written to the log: the row is the target.
  logAdmin(uidOf(c), 'unlock-login', 'login_failure')
  return c.body(null, 204)
})
