// The state and actions of the user dialog (spec 006 S-3, S-8; spec 013 S-24). New: e-mail, name, role, a temporary
// password. Existing: name, role, status (approve, ban, unban), end sessions, a new password, delete. Every request is
// the one the dialog sent before; the session is noted when an action starts and checked before each request, so a
// change of account in between sends nothing more (spec 010 A-21). The server checks every action again.
import { computed, ref } from 'vue'

import { t, type MessageKey } from '../../i18n'
import { ApiError, api } from '../../lib/api'
import { generatePassword } from '../../lib/password-gen'
import { sessionScope } from '../../lib/store'
import type { User } from './admin'

export type Status = 'active' | 'pending' | 'banned'
export const statusOf = (u: User): Status => (u.banned ? 'banned' : u.status)
export const roleHint = (r: string) =>
  t(r === 'admin' ? 'admin.roleHintAdmin' : 'admin.roleHintUser')
export const stateHint = (s: Status) => t(`admin.stateHint.${s}` as MessageKey)

export interface UserFormState {
  email: string
  name: string
  role: 'admin' | 'user'
  status: Status
  password: string
  typePw: boolean
  confirm: string
  asking: boolean
}
export interface UserFormProps {
  user: User | null
  meId: string
  users: readonly User[]
  pwMin: number
}
export interface UserFormEvents {
  done: (msg: string) => void
  close: () => void
}

class SessionChanged extends Error {}
type Step = (request: () => Promise<unknown>) => Promise<unknown>

export function useUserForm(props: UserFormProps, ev: UserFormEvents) {
  const u = props.user
  const e = ref<UserFormState>({
    email: u?.email ?? '',
    name: u?.name ?? '',
    role: u?.role ?? ('user' as 'admin' | 'user'),
    status: u ? statusOf(u) : ('active' as Status),
    password: '',
    typePw: false,
    confirm: '',
    asking: false,
  })
  const error = ref('')
  const busy = ref(false)
  const made = ref('')
  const askBan = ref(false)
  const lastAdmin = computed(
    () => props.users.filter((x) => x.role === 'admin' && !x.banned).length <= 1,
  )
  const ROLES = computed(() => {
    const lock = !!u && u.id === props.meId && u.role === 'admin' && lastAdmin.value
    return [
      { id: 'user' as const, label: t('shell.roleUser'), off: lock },
      { id: 'admin' as const, label: t('shell.roleAdmin'), off: lock },
    ]
  })
  const STATES = computed(() =>
    u
      ? [
          { id: 'active' as const, label: t('admin.statusActive') },
          {
            id: 'pending' as const,
            label: t('admin.statusPending'),
            off: statusOf(u) !== 'pending',
          },
          { id: 'banned' as const, label: t('admin.statusBanned'), off: u.id === props.meId },
        ]
      : [],
  )

  async function act(
    fn: (step: Step) => Promise<unknown>,
    done: string | (() => string),
    keepOpen = false,
  ) {
    const scope = sessionScope()
    const step: Step = async (request) => {
      if (!scope.alive()) throw new SessionChanged()
      return request()
    }
    busy.value = true
    error.value = ''
    try {
      await fn(step)
      if (!scope.alive()) return
      ev.done(typeof done === 'string' ? done : done())
      if (!keepOpen) ev.close()
    } catch (err) {
      if (err instanceof SessionChanged || !scope.alive()) return
      error.value = err instanceof ApiError ? err.message : t('admin.failed')
    } finally {
      if (scope.alive()) busy.value = false
    }
  }
  function save() {
    const x = e.value
    if (!u) {
      if (!/^\S+@\S+\.\S+$/.test(x.email.trim())) return (error.value = t('admin.checkEmail'))
      if (!x.name.trim()) return (error.value = t('admin.needName'))
      if (x.password && x.password.length < props.pwMin)
        return (error.value = t('security.tempPwShort', { min: props.pwMin }))
      return act(
        (step) =>
          step(() =>
            api('POST', '/api/auth/admin/create-user', {
              email: x.email.trim(),
              name: x.name.trim(),
              role: x.role,
              ...(x.password ? { password: x.password } : {}),
            }),
          ),
        x.password ? t('admin.created') : t('admin.createdLink'),
      )
    }
    if (x.typePw && x.password && x.password.length < props.pwMin)
      return (error.value = t('security.pwShort', { min: props.pwMin }))
    if (x.status === 'banned' && statusOf(u) !== 'banned' && !askBan.value)
      return (askBan.value = true)
    return update()
  }
  function update() {
    if (!u) return
    askBan.value = false
    const x = e.value
    const from = statusOf(u)
    let done = t('settings.general.saved')
    return act(
      async (step) => {
        if (x.name.trim() && x.name.trim() !== u.name)
          await step(() =>
            api('POST', '/api/auth/admin/update-user', {
              userId: u.id,
              data: { name: x.name.trim() },
            }),
          )
        if (x.role !== u.role)
          await step(() => api('POST', `/api/admin/users/${u.id}/role`, { role: x.role }))
        if (x.status !== from) {
          if (x.status === 'banned') {
            await step(() => api('POST', `/api/admin/users/${u.id}/ban`, {}))
            done = t('admin.banned')
          } else if (from === 'banned') {
            await step(() => api('POST', '/api/auth/admin/unban-user', { userId: u.id }))
            done = t('admin.unbanned')
          } else if (x.status === 'active' && from === 'pending') {
            await step(() =>
              api('POST', '/api/auth/admin/update-user', {
                userId: u.id,
                data: { status: 'active' },
              }),
            )
            done = t('admin.approved', { email: u.email })
          }
        }
        if (x.typePw && x.password) {
          await step(() =>
            api('POST', '/api/auth/admin/set-user-password', {
              userId: u.id,
              newPassword: x.password,
            }),
          )
          done = t('admin.pwReset')
        }
      },
      () => done,
    )
  }
  const endSessions = () => {
    if (u)
      void act(
        (step) => step(() => api('POST', '/api/auth/admin/revoke-user-sessions', { userId: u.id })),
        t('admin.sessionsEnded'),
        true,
      )
  }
  function remove() {
    if (!u) return
    if (e.value.confirm.trim().toLowerCase() !== u.email.toLowerCase())
      return (error.value = t('admin.confirmEmailText'))
    return act(
      (step) =>
        step(() =>
          api('DELETE', `/api/admin/users/${u.id}`, { confirmEmail: e.value.confirm.trim() }),
        ),
      t('admin.deleted', { email: u.email }),
    )
  }
  function makePassword() {
    made.value = generatePassword()
    e.value.typePw = true
    e.value.password = made.value
  }
  return {
    e,
    error,
    busy,
    made,
    askBan,
    ROLES,
    STATES,
    save,
    update,
    endSessions,
    remove,
    makePassword,
  }
}
