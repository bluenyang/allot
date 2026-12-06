<script setup lang="ts">
// 관리 › 사용자 › 새 계정 / 관리 (spec 006 S-3, S-8; spec 013 S-24; spec 022: the kit's large dialog). New: e-mail, name,
// role, and a temporary password (typed, made by 만들기, or none: the account links to the first external sign-in with
// that e-mail). Existing: name, role (the last admin cannot step down), status (active / pending / banned: approve, ban
// — asked first — unban), 로그인 모두 끊기, a new password (made or typed), and delete with the e-mail typed again. Every
// request is the one the screen before sent; the session is noted when an action starts and checked before each
// request, so a change of account in between sends nothing more (spec 010 A-21). The server checks every action again.
import { computed, ref } from 'vue'

import { lang, t, type MessageKey } from '../../i18n'
import { ApiError, api } from '../../lib/api'
import { generatePassword } from '../../lib/password-gen'
import { sessionScope } from '../../lib/store'
import Button from '../ui/Button.vue'
import CopyRow from '../ui/CopyRow.vue'
import DangerBox from '../ui/DangerBox.vue'
import Dialog from '../ui/Dialog.vue'
import Field from '../ui/Field.vue'
import Note from '../ui/Note.vue'
import PasswordInput from '../ui/PasswordInput.vue'
import Seg from '../ui/Seg.vue'
import TextInput from '../ui/TextInput.vue'
import { ADMISSION, type User } from './admin'

const props = defineProps<{
  user: User | null
  meId: string
  users: readonly User[]
  pwMin: number
}>()
const emit = defineEmits<{ close: []; done: [msg: string] }>()

type Status = 'active' | 'pending' | 'banned'
const statusOf = (u: User): Status => (u.banned ? 'banned' : u.status)
const u = props.user
const e = ref({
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
const fmt = (at: string) =>
  new Date(at).toLocaleDateString(lang.value === 'en' ? 'en-US' : 'ko-KR', {
    dateStyle: 'medium',
  })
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
const roleHint = (r: string) => t(r === 'admin' ? 'admin.roleHintAdmin' : 'admin.roleHintUser')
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
const stateHint = (s: Status) => t(`admin.stateHint.${s}` as MessageKey)

class SessionChanged extends Error {}
type Step = (request: () => Promise<unknown>) => Promise<unknown>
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
    emit('done', typeof done === 'string' ? done : done())
    if (!keepOpen) emit('close')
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
</script>

<template>
  <Dialog
    v-if="!askBan"
    :title="u ? u.email : t('admin.newAccount')"
    :hint="
      u
        ? t('admin.userSub', { via: ADMISSION(u.admission), date: fmt(u.createdAt) })
        : t('admin.newAccountSub')
    "
    :width="600"
    data-testid="user-dialog"
    @close="emit('close')"
  >
    <Field
      class="gap-2!"
      v-if="!u"
      v-slot="{ id }"
      :label="t('login.email')"
      req
      ><TextInput
        :id="id"
        v-model="e.email"
        type="email"
        autocomplete="off"
        placeholder="name@example.com"
        data-testid="u-email"
    /></Field>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('admin.name')"
      ><TextInput
        :id="id"
        v-model="e.name"
        :placeholder="u ? undefined : t('admin.namePh')"
        data-testid="u-name"
    /></Field>
    <div
      data-testid="field"
      class="fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        id="u-role"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('admin.role') }}</span
      ><Seg
        class="flex! w-full!"
        v-model="e.role"
        :items="ROLES"
        labelledby="u-role"
      /><span class="m-0 text-13 leading-[1.45] text-ink-3">{{ roleHint(e.role) }}</span>
    </div>
    <div
      data-testid="field"
      v-if="u"
      class="fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        id="u-st"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('admin.status') }}</span
      ><Seg
        class="flex! w-full!"
        v-model="e.status"
        :items="STATES"
        labelledby="u-st"
      /><span class="m-0 text-13 leading-[1.45] text-ink-3">{{ stateHint(e.status) }}</span>
    </div>
    <span v-if="u"
      ><Button
        sm
        icon="logout"
        :disabled="busy"
        data-testid="u-end"
        @click="endSessions"
        >{{ t('admin.endSessions') }}</Button
      ></span
    >

    <Field
      class="gap-2!"
      v-if="e.typePw"
      v-slot="{ id }"
      :label="u ? t('admin.newPw') : t('admin.tempPw')"
      :hint="u ? t('admin.newPwHint') : t('admin.tempPwNote')"
    >
      <div class="setline flex items-center gap-2">
        <PasswordInput
          :id="id"
          v-model="e.password"
          autocomplete="new-password"
        /><Button @click="makePassword">{{ t('security.generate') }}</Button>
      </div>
    </Field>
    <div
      data-testid="field"
      v-else-if="!u"
      class="fld flex min-w-0 flex-col gap-2"
    >
      <div class="setline flex flex-wrap items-center gap-2">
        <span class="min-w-0 grow">{{ t('admin.noPwBox') }}</span
        ><Button
          sm
          kind="ghost"
          @click="e.typePw = true"
          >{{ t('admin.pickPw') }}</Button
        ><Button
          sm
          kind="ghost"
          @click="makePassword"
          >{{ t('admin.autoPw') }}</Button
        >
      </div>
      <span class="m-0 text-13 leading-[1.45] text-ink-3">{{ t('admin.noPwHint') }}</span>
    </div>
    <span
      v-else
      class="flex flex-wrap items-center gap-1.5"
      ><Button
        sm
        icon="key"
        @click="makePassword"
        >{{ t('admin.makePw') }}</Button
      ><Button
        sm
        kind="ghost"
        @click="e.typePw = true"
        >{{ t('admin.typePw') }}</Button
      ></span
    >
    <div
      data-testid="field"
      v-if="made && e.typePw && e.password === made"
      class="fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('security.generated') }}</span
      ><CopyRow
        :value="made"
        :label="t('security.copy')"
        :what="t('security.generated')"
      /><span class="m-0 text-13 leading-[1.45] text-ink-3">{{ t('security.generatedNote') }}</span>
    </div>

    <template v-if="u">
      <DangerBox
        :title="t('admin.deleteTitle')"
        :text="t('admin.deleteNote')"
      >
        <Button
          sm
          kind="bad"
          icon="trash"
          :disabled="u.id === meId"
          @click="e.asking = true"
          >{{ t('admin.delete') }}</Button
        >
      </DangerBox>
      <template v-if="e.asking && u.id !== meId">
        <Field
          class="gap-2!"
          v-slot="{ id }"
          :label="t('admin.deleteLabel')"
          ><TextInput
            :id="id"
            v-model="e.confirm"
            autocomplete="off"
            data-testid="u-del-email"
        /></Field>
        <span
          ><Button
            sm
            kind="danger"
            icon="trash"
            :disabled="busy"
            data-testid="u-del"
            @click="remove"
            >{{ t('admin.deleteBtn') }}</Button
          ></span
        >
      </template>
    </template>
    <Note
      v-if="error"
      warn
      role="alert"
      >{{ error }}</Note
    >
    <template #foot>
      <span class="grow text-13 text-ink-3">{{
        u && u.id === meId ? t('admin.ownNoDelete') : ''
      }}</span>
      <Button
        sm
        kind="ghost"
        @click="emit('close')"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="pri"
        :disabled="busy"
        data-testid="u-save"
        @click="save"
        >{{ t('common.save') }}</Button
      >
    </template>
  </Dialog>
  <Dialog
    v-else-if="u"
    :title="t('admin.ban')"
    :width="480"
    @close="askBan = false"
  >
    <Note warn>{{ t('admin.confirmBan', { email: u.email }) }}</Note>
    <template #foot
      ><span class="grow" /><Button
        sm
        kind="ghost"
        @click="askBan = false"
        >{{ t('common.cancel') }}</Button
      ><Button
        sm
        kind="danger"
        :disabled="busy"
        data-testid="u-ban-ok"
        @click="update"
        >{{ t('admin.ban') }}</Button
      ></template
    >
  </Dialog>
</template>
