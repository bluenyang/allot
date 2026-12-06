import { lang, t } from '../../i18n'
import type { KeyItem } from '../../lib/keys'

/** Texts of the API key dialog (설정 › AI): dates, last use, the scope line. */
const loc = () => (lang.value === 'en' ? 'en-US' : 'ko-KR')
export const dateOf = (at: string | null) =>
  at ? new Date(at).toLocaleDateString(loc(), { dateStyle: 'medium' }) : ''
export const used = (at: string | null) =>
  at
    ? new Date(at).toLocaleString(loc(), { dateStyle: 'medium', timeStyle: 'short' })
    : t('settingsAi.neverUsed')
export const writes = (x: KeyItem) => (x.permissions.mcp ?? []).includes('write')
export const scopeText = (x: KeyItem) =>
  !writes(x)
    ? t('settingsAi.read')
    : `${t('settingsAi.readWrite')} · ${x.confirm === 'chat' ? t('settingsAi.confirmChatShort') : t('settingsAi.confirmUiShort')}`
