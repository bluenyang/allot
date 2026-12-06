import { eq } from 'drizzle-orm'
import { Hono } from 'hono'
import type { z } from 'zod'

import { adminCanSignInWithout, logAdmin } from '../admin'
import type { AppEnv } from '../app-env'
import { getAuthConfig, getOidcIssuer, reloadAuth, withAuthLock } from '../auth'
import {
  EXTERNAL,
  PROVIDERS,
  problemOf,
  readProviderRow,
  RULES_OF,
  secretRef,
  usable,
  type AuthConfig,
  type Field,
  type ProviderConfig,
  type ProviderId,
  type RuleKind,
} from '../auth-config'
import { body } from '../body'
import { encryptField, SYSTEM } from '../crypto/keys'
import { db } from '../db/client'
import * as t from '../db/schema'
import { langOf, msg, MsgError, text, type Lang } from '../messages'
import { fetchDiscovery } from '../providers'
import * as v from '../validation'
import { uidOf } from './common'

export const providerRoutes = new Hono<AppEnv>()

/** What the admin screen shows for one provider. Never the client secret itself. */
function view(cfg: AuthConfig, id: ProviderId, lang: Lang) {
  const p = cfg.providers[id]
  const { clientSecret, ...values } = p
  return {
    id,
    values,
    secretSet: clientSecret !== '',
    source: cfg.source[id],
    problem: cfg.problems[id] ? text(lang, cfg.problems[id]) : null,
    usable: usable(cfg, id),
    ruleKinds: id === 'password' ? [] : RULES_OF[id],
  }
}

providerRoutes.get('/providers', (c) => {
  const cfg = getAuthConfig()
  return c.json({ providers: PROVIDERS.map((id) => view(cfg, id, langOf(c))) })
})

type Update = z.infer<typeof v.providerUpdate>

/** The fields a request touches, in the configuration's field names (for the env lock). */
function fieldsOf(u: Update): Field[] {
  const f: Field[] = []
  if (u.enabled !== undefined) f.push('enabled')
  if (u.signup !== undefined) f.push('signup')
  for (const k of Object.keys(u.rules ?? {}) as RuleKind[]) f.push(`rules.${k}`)
  for (const k of Object.keys(u.options ?? {})) f.push(k as Field)
  if (u.clientSecret !== undefined) f.push('clientSecret')
  return f
}

/** The provider as it would be after the update. */
function apply(p: ProviderConfig, u: Update): ProviderConfig {
  const next: ProviderConfig = { ...p, rules: { ...p.rules }, scopes: [...p.scopes] }
  if (u.enabled !== undefined) next.enabled = u.enabled
  if (u.signup !== undefined) next.signup = u.signup
  for (const [k, list] of Object.entries(u.rules ?? {}) as [RuleKind, string[]][])
    next.rules[k] = [...new Set(list)]
  const o = u.options ?? {}
  if (o.name !== undefined) next.name = o.name
  if (o.clientId !== undefined) next.clientId = o.clientId
  if (o.discoveryUrl !== undefined) next.discoveryUrl = o.discoveryUrl
  if (o.scopes !== undefined) next.scopes = o.scopes
  if (o.groupsClaim !== undefined) next.groupsClaim = o.groupsClaim
  if (u.clientSecret !== undefined) next.clientSecret = u.clientSecret ?? ''
  return next
}

providerRoutes.put('/providers/:id', body(v.providerUpdate), (c) =>
  withAuthLock(async () => {
    // Read, check, write, rebuild and (on failure) restore as one step (review 1, R2).
    const id = c.req.param('id') as ProviderId
    if (!PROVIDERS.includes(id)) return c.json({ error: msg(c, 'providerUnknown') }, 404)
    const u = c.req.valid('json')
    const cfg = getAuthConfig()
    const fields = fieldsOf(u)
    if (!fields.length) return c.json({ error: msg(c, 'nothingToChange') }, 400)
    if (id === 'password' && fields.some((f) => f !== 'enabled'))
      return c.json({ error: msg(c, 'passwordToggleOnly') }, 400)
    if (id !== 'password') {
      const allowed = new Set(RULES_OF[id])
      const badRule = Object.keys(u.rules ?? {}).find((k) => !allowed.has(k as RuleKind))
      if (badRule)
        return c.json(
          { error: msg(c, 'ruleNotAllowed', { id, rule: badRule }), path: `rules.${badRule}` },
          400,
        )
      const oidcOnly = ['name', 'discoveryUrl', 'scopes', 'groupsClaim'] as const
      const badOpt = id !== 'oidc' && oidcOnly.find((k) => u.options?.[k] !== undefined)
      if (badOpt)
        return c.json(
          { error: msg(c, 'oidcOnly', { opt: badOpt }), path: `options.${badOpt}` },
          400,
        )
    }
    const locked = fields.filter((f) => cfg.source[id][f] === 'env')
    if (locked.length) return c.json({ error: msg(c, 'envLocked'), fields: locked }, 409)

    const next = apply(cfg.providers[id], u)
    const problem = problemOf(next)
    if (problem) return c.json({ error: text(langOf(c), problem) }, 400)
    // The OIDC issuer after the change: newly discovered when OIDC is the one being changed.
    let issuer = id === 'oidc' ? undefined : getOidcIssuer()
    if (id === 'oidc' && next.enabled) {
      try {
        issuer = (await fetchDiscovery(next.discoveryUrl, !!process.env.TRUSTED_ORIGINS?.trim()))
          .issuer
      } catch (e) {
        return c.json(
          {
            error: e instanceof MsgError ? msg(c, e.ref) : (e as Error).message,
            path: 'options.discoveryUrl',
          },
          400,
        )
      }
    }
    // An admin must still be able to sign in once the change is made (spec 006 S-11).
    const after = { ...cfg, providers: { ...cfg.providers, [id]: next } }
    const passwordAfter = after.providers.password.enabled
    if (!passwordAfter) {
      const externals = EXTERNAL.filter(
        (x) => after.providers[x].enabled && !problemOf(after.providers[x]),
      )
      if (!(await adminCanSignInWithout(externals, issuer))) {
        return c.json({ error: msg(c, 'passwordOffNoAdmin') }, 409)
      }
    }

    const before = await readProviderRow(id)
    const o = { ...before?.options } as Record<string, unknown>
    for (const [k, val] of Object.entries(u.options ?? {})) o[k] = val
    const rules = { ...before?.rules } as Record<string, string[]>
    for (const [k, list] of Object.entries(u.rules ?? {})) rules[k] = [...new Set(list as string[])]
    const row = {
      id,
      enabled: u.enabled ?? before?.enabled ?? null,
      signup: u.signup ?? before?.signup ?? null,
      rules: Object.keys(rules).length ? rules : null,
      options: Object.keys(o).length ? o : null,
      clientSecretEnc:
        u.clientSecret === undefined
          ? (before?.clientSecretEnc ?? null)
          : u.clientSecret === null
            ? null
            : await encryptField(SYSTEM, secretRef(id), u.clientSecret),
      updatedAt: new Date(),
      updatedBy: uidOf(c),
    }
    await db
      .insert(t.authProvider)
      .values(row)
      .onConflictDoUpdate({ target: t.authProvider.id, set: row })
    try {
      await reloadAuth()
    } catch (e) {
      // Put the previous settings back; the current instance was never replaced.
      if (before)
        await db
          .insert(t.authProvider)
          .values(before)
          .onConflictDoUpdate({ target: t.authProvider.id, set: before })
      else await db.delete(t.authProvider).where(eq(t.authProvider.id, id))
      console.warn(`auth: reload failed, settings for ${id} restored: ${(e as Error).message}`)
      return c.json({ error: msg(c, 'applyFailed') }, 400)
    }
    logAdmin(uidOf(c), `provider ${id} (${fields.join(', ')})`, id)
    return c.json(view(getAuthConfig(), id, langOf(c)))
  }),
)
