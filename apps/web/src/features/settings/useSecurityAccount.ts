import { onActivated, onMounted, reactive, ref } from 'vue'

import { t } from '../../i18n'
import { ApiError, api } from '../../lib/api'
import { authClient } from '../../lib/auth-client'
import {
  loadMethods,
  providerName,
  startSocial,
  takeErrorFromUrl,
  type Method,
} from '../../lib/auth-ui'
import { generatePassword } from '../../lib/password-gen'
import { showToast } from '../../lib/toast'

export interface Me {
  id: string
  email: string
  name: string
  role: string
}
export interface Linked {
  id: string
  providerId: string
  accountId: string
  createdAt: string
}

/** The state and calls of 설정 › 로그인·보안; the cards take this reactive object as their `s` prop. */
export function useSecurityAccount() {
  const me = ref<Me | null>(null)
  const linked = ref<Linked[]>([])
  const methods = ref<Method[]>([])
  const error = ref('')
  const busy = ref(false)
  const pw = ref({ current: '', next: '', again: '' })
  /** The server's minimum for a new password (spec 013 S-24); 8 until it answers. */
  const minLength = ref(8)
  /** A password made by 만들기, shown until the form is saved or cleared; it is sent only with the form. */
  const made = ref('')
  /** The linked sign-ins and the server's methods have answered: until then the screen cannot tell if a password exists. */
  const listed = ref(false)
  const fail = (e: unknown, fallback: string) => {
    error.value = e instanceof ApiError ? e.message : fallback
  }
  const say = (m: string) => {
    error.value = ''
    showToast(m)
  }

  async function load() {
    error.value ||= takeErrorFromUrl()
    try {
      me.value = (await api<{ user: Me }>('GET', '/api/me')).user
      linked.value = await api<Linked[]>('GET', '/api/auth/list-accounts')
      methods.value = await loadMethods()
      listed.value = true
      const policy = await api<{ minLength: number }>('GET', '/api/password-policy').catch(
        () => null,
      )
      if (policy) minLength.value = policy.minLength
    } catch (e) {
      fail(e, t('account.loadFailed'))
    }
  }
  onMounted(load)
  onActivated(load)

  const hasPassword = () => linked.value.some((a) => a.providerId === 'credential')
  const passwordOn = () => methods.value.some((m) => m.id === 'password')
  const linkable = () =>
    methods.value.filter(
      (m) => m.id !== 'password' && !linked.value.some((a) => a.providerId === m.id),
    )
  const nameOf = (id: string) => methods.value.find((m) => m.id === id)?.name ?? providerName(id)
  const fmt = (at: string) => new Date(at).toLocaleDateString('ko-KR', { dateStyle: 'medium' })

  async function link(provider: string) {
    error.value = ''
    busy.value = true
    try {
      // Back to this tab (spec 012 S-5).
      await startSocial(provider, `${window.location.origin}/settings/security`, true)
    } catch (e) {
      busy.value = false
      fail(e, t('account.linkFailed'))
    }
  }
  const unlinking = ref<Linked | null>(null)
  function askUnlink(a: Linked) {
    if (linked.value.length <= 1) return (error.value = t('account.lastMethod'))
    unlinking.value = a
  }
  async function unlink() {
    const a = unlinking.value
    if (!a) return
    if (linked.value.length <= 1) {
      unlinking.value = null
      return (error.value = t('account.lastMethod'))
    }
    error.value = ''
    busy.value = true
    try {
      await api('POST', '/api/auth/unlink-account', { accountId: a.id })
      unlinking.value = null
      say(t('account.unlinked'))
      await load()
    } catch (e) {
      unlinking.value = null
      fail(e, t('account.unlinkFailed'))
    } finally {
      busy.value = false
    }
  }

  async function changePassword() {
    error.value = ''
    if (pw.value.next.length < minLength.value)
      return (error.value = t('security.pwShort', { min: minLength.value }))
    if (pw.value.next !== pw.value.again) return (error.value = t('account.pwMismatch'))
    busy.value = true
    try {
      await api('POST', '/api/auth/change-password', {
        currentPassword: pw.value.current,
        newPassword: pw.value.next,
        revokeOtherSessions: true,
      })
      pw.value = { current: '', next: '', again: '' }
      made.value = ''
      say(t('account.pwChanged'))
    } catch (e) {
      fail(e, t('account.pwFailed'))
    } finally {
      busy.value = false
    }
  }

  // ── adding a password to an account that signs in externally only (spec 016 S-5) ──
  const np = ref({ next: '', again: '' })
  /** The server said the session is more than a day old: sign in again first. */
  const reauth = ref(false)
  async function addPassword() {
    error.value = ''
    reauth.value = false
    if (np.value.next.length < minLength.value)
      return (error.value = t('security.pwShort', { min: minLength.value }))
    if (np.value.next !== np.value.again) return (error.value = t('account.pwMismatch'))
    busy.value = true
    try {
      await api('POST', '/api/account/password', { newPassword: np.value.next })
      np.value = { next: '', again: '' }
      made.value = ''
      say(t('account.pwAdded'))
      await load()
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) reauth.value = true
      fail(e, t('account.addPwFailed'))
    } finally {
      busy.value = false
    }
  }
  function generateNew() {
    made.value = generatePassword()
    np.value = { next: made.value, again: made.value }
  }
  function generate() {
    made.value = generatePassword()
    pw.value = { ...pw.value, next: made.value, again: made.value }
  }
  const signInAgain = () => authClient.signOut()
  return reactive({
    me,
    linked,
    methods,
    error,
    busy,
    pw,
    np,
    made,
    minLength,
    reauth,
    listed,
    unlinking,
    nameOf,
    fmt,
    askUnlink,
    unlink,
    link,
    changePassword,
    addPassword,
    generate,
    generateNew,
    signInAgain,
    hasPassword,
    passwordOn,
    linkable,
  })
}
export type SecurityState = ReturnType<typeof useSecurityAccount>
