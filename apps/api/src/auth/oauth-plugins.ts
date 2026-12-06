import { cimd } from '@better-auth/cimd'
import { fetchClientMetadataResource } from '@better-auth/cimd/node'
import { mcp } from '@better-auth/mcp'
import { jwt } from 'better-auth/plugins/jwt'

import { mcpResource, OAUTH_SCOPES, oauthPossible, publicBase } from '../oauth'

/**
 * The OAuth authorization server for /mcp (spec 015 S-2–S-8, S-12). Installed only when the public URL can carry it
 * (https, or http on loopback: server/oauth.ts oauthPossible); whether its paths answer is the switch, checked in the hook.
 */
export function oauthPlugins() {
  if (!oauthPossible()) return []
  const base = publicBase()
  return [
    // Signs the access tokens (EdDSA keys in `jwks`, private keys encrypted). The issuer is the origin, so the
    // authorization server metadata sits at the root /.well-known/oauth-authorization-server (server/app.ts).
    // No set-auth-jwt header on sessions and no /token: the app's own sessions stay cookies.
    jwt({ disableSettingJwtHeader: true, jwt: { issuer: base } }),
    mcp({
      resource: mcpResource(base),
      // Both are the app's screens (src/Root.vue): sign in, then the consent screen.
      loginPage: '/oauth/login',
      consentPage: '/oauth/consent',
      scopes: OAUTH_SCOPES,
      // S-8: a refresh token is used once; a second use is refused (no 30 s window).
      refreshTokenReuseInterval: 0,
      // S-3: dynamic registration for every client (open while the switch is on), with CIMD next to it.
      allowDynamicClientRegistration: true,
      allowUnauthenticatedClientRegistration: true,
      // Native clients (Claude Code, Codex, Gemini CLI) that leave out application_type and call back on
      // loopback register as native; web clients keep the exact redirect rules.
      clientRegistrationDefaultApplicationType: 'infer',
      // S-12: the plugin's defaults, written out.
      accessTokenExpiresIn: 3600,
      refreshTokenExpiresIn: 30 * 24 * 3600,
      codeExpiresIn: 600,
      rateLimit: {
        register: { window: 60, max: 5 },
        token: { window: 60, max: 20 },
        authorize: { window: 60, max: 30 },
      },
    }),
    // S-3: Client ID Metadata Documents, fetched only through the package's Node transport (resolve once, public
    // addresses only, pinned connection, no redirects).
    cimd({ fetchClientMetadataResource, metadataProfile: 'mcp-2026-07-28' }),
  ]
}
