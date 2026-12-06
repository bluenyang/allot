import type { ProviderId } from '../auth-config'

/** Which login method a Better Auth path starts or completes, if any. */
export function methodOf(ctx: {
  path: string
  body?: unknown
  params?: Record<string, string | undefined>
}): ProviderId | 'unknown' | undefined {
  if (ctx.path === '/sign-in/email') return 'password'
  if (ctx.path === '/sign-in/social' || ctx.path === '/link-social') {
    const p = (ctx.body as { provider?: unknown } | undefined)?.provider
    return typeof p === 'string' && ['oidc', 'github', 'google'].includes(p)
      ? (p as ProviderId)
      : 'unknown'
  }
  if (ctx.path === '/callback/:id') {
    const p = ctx.params?.id
    return p && ['oidc', 'github', 'google'].includes(p) ? (p as ProviderId) : 'unknown'
  }
  return undefined
}

/** Better Auth endpoints that hand out stored provider tokens: nothing uses them in 0.1.2 and the tokens are sealed. */
export const CLOSED_PATHS = ['/get-access-token', '/refresh-token', '/account-info']
