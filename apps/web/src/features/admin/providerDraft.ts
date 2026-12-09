// The provider dialog's draft: what the form starts with, which fields env locks, and the body that 저장 sends (only what
// changed and what env does not set; PUT /api/admin/providers/:id). No calls.
import { t, type MessageKey } from '../../i18n'
import type { Field as PField, Provider } from './admin'

export interface ProviderDraft {
  enabled: boolean
  signup: Provider['values']['signup']
  name: string
  clientId: string
  discoveryUrl: string
  scopes: string
  groupsClaim: string
  rules: Record<string, string>
  secret: string
  dropSecret: boolean
}

export const isLocked = (pv: Provider, f: PField) => pv.source[f] === 'env'

export const draftOf = (pv: Provider): ProviderDraft => ({
  enabled: pv.values.enabled,
  signup: pv.values.signup,
  name: pv.values.name,
  clientId: pv.values.clientId,
  discoveryUrl: pv.values.discoveryUrl,
  scopes: pv.values.scopes.join(' '),
  groupsClaim: pv.values.groupsClaim,
  rules: Object.fromEntries(
    pv.ruleKinds.map((k) => [k, (pv.values.rules[k] ?? []).join(', ')]),
  ) as Record<string, string>,
  secret: '',
  dropSecret: false,
})

export const RULE_LABEL = (k: string) => t(`admin.ruleKind.${k}` as MessageKey)
export const RULE_PH = (k: string) =>
  k === 'emails'
    ? `${t('admin.eg')} family@example.com, me@example.com`
    : t(`admin.rulePh.${k}` as MessageKey)
export const RULE_HINT = (k: string) => t(`admin.ruleHint.${k}` as MessageKey)
const lines = (s: string) =>
  s
    .split(/[\n,]+/)
    .map((x) => x.trim())
    .filter(Boolean)

/** The body of PUT /api/admin/providers/:id for a draft: only what changed and what env does not set. */
export function providerBody(pv: Provider, x: ProviderDraft): Record<string, unknown> {
  const body: Record<string, unknown> = {}
  const can = (f: PField) => !isLocked(pv, f)
  if (can('enabled') && x.enabled !== pv.values.enabled) body.enabled = x.enabled
  if (pv.id === 'password') return body
  if (can('signup') && x.signup !== pv.values.signup) body.signup = x.signup
  const rules: Record<string, string[]> = {}
  for (const k of pv.ruleKinds) {
    const next = lines(x.rules[k] ?? '')
    if (can(`rules.${k}`) && JSON.stringify(next) !== JSON.stringify(pv.values.rules[k] ?? []))
      rules[k] = next
  }
  if (Object.keys(rules).length) body.rules = rules
  const options: Record<string, unknown> = {}
  if (can('clientId') && x.clientId.trim() && x.clientId.trim() !== pv.values.clientId)
    options.clientId = x.clientId.trim()
  if (pv.id === 'oidc') {
    if (can('name') && x.name.trim() && x.name.trim() !== pv.values.name)
      options.name = x.name.trim()
    if (
      can('discoveryUrl') &&
      x.discoveryUrl.trim() &&
      x.discoveryUrl.trim() !== pv.values.discoveryUrl
    )
      options.discoveryUrl = x.discoveryUrl.trim()
    const scopes = x.scopes.split(/\s+/).filter(Boolean)
    if (can('scopes') && scopes.length && scopes.join(' ') !== pv.values.scopes.join(' '))
      options.scopes = scopes
    if (
      can('groupsClaim') &&
      x.groupsClaim.trim() &&
      x.groupsClaim.trim() !== pv.values.groupsClaim
    )
      options.groupsClaim = x.groupsClaim.trim()
  }
  if (Object.keys(options).length) body.options = options
  if (can('clientSecret') && x.secret) body.clientSecret = x.secret
  else if (can('clientSecret') && x.dropSecret) body.clientSecret = null
  return body
}
