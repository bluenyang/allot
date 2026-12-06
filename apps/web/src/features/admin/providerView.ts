// How the admin screen words the login methods and the OAuth switch (no calls).
import { t, type MessageKey } from '../../i18n'
import type { OAuthSwitch, Provider } from './admin'

export const SIGNUP = (id: string) => t(`admin.signup.${id}` as MessageKey)
export const provPill = (p: Provider) =>
  p.usable
    ? { tone: 'in' as const, text: t('common.on') }
    : p.values.enabled
      ? { tone: 'warn' as const, text: t('admin.onUnusable') }
      : { tone: 'none' as const, text: t('common.off') }
export const PROV_ICON = { password: 'lock', oidc: 'key', github: 'user', google: 'globe' } as const
export const oauthPillOf = (o: OAuthSwitch | null) =>
  !o
    ? null
    : o.enabled && o.possible
      ? { tone: 'in' as const, text: t('common.on') }
      : o.enabled
        ? { tone: 'warn' as const, text: t('admin.onUnusable') }
        : { tone: 'none' as const, text: t('common.off') }
