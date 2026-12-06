// The shapes the admin API answers (spec 006 S-3, S-8; spec 013 S-24; spec 015 S-10) and their names on screen. No calls.
import { t, type MessageKey } from '../../i18n'

export interface User {
  id: string
  email: string
  name: string
  role: 'admin' | 'user'
  status: 'active' | 'pending'
  admission: string
  banned: boolean
  createdAt: string
}
export type Field =
  | 'enabled'
  | 'signup'
  | 'name'
  | 'clientId'
  | 'clientSecret'
  | 'discoveryUrl'
  | 'scopes'
  | 'groupsClaim'
  | `rules.${string}`
export interface Provider {
  id: 'password' | 'oidc' | 'github' | 'google'
  values: {
    enabled: boolean
    signup: 'closed' | 'approval' | 'rules'
    rules: Record<string, string[]>
    name: string
    clientId: string
    discoveryUrl: string
    scopes: string[]
    groupsClaim: string
  }
  secretSet: boolean
  source: Partial<Record<Field, 'default' | 'db' | 'env'>>
  problem: string | null
  usable: boolean
  ruleKinds: string[]
}
export interface PwPolicy {
  minLength: number
  lockout: { enabled: boolean; attempts: number; minutes: number }
}
export interface Lock {
  email: string
  until: string
  count: number
}
export interface OAuthSwitch {
  enabled: boolean
  source: 'default' | 'db' | 'env'
  locked: boolean
  possible: boolean
}

/** How an account came in, in words (an unknown value as it is). */
export const ADMISSION = (a: string) =>
  ['seed', 'admin', 'approval', 'rule', 'bootstrap'].includes(a)
    ? t(`admin.admission.${a}` as MessageKey)
    : a
/** A login method's name. */
export const TITLE = (id: string) =>
  id === 'password'
    ? t('auth.password')
    : (({ oidc: 'OIDC', github: 'GitHub', google: 'Google' } as Record<string, string>)[id] ?? id)
