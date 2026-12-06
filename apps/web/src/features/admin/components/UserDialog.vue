<script setup lang="ts">
// 관리 › 사용자 › 새 계정 / 관리 (spec 006 S-3, S-8; spec 013 S-24; spec 022: the kit's large dialog). New: e-mail, name,
// role, and a temporary password (typed, made by 만들기, or none: the account links to the first external sign-in with
// that e-mail). Existing: name, role (the last admin cannot step down), status (active / pending / banned: approve, ban
// — asked first — unban), 로그인 모두 끊기, a new password (made or typed), and delete with the e-mail typed again. The
// state and the requests are in useUserForm.
import Button from '../../../components/ui/Button.vue'
import Dialog from '../../../components/ui/Dialog.vue'
import Field from '../../../components/ui/Field.vue'
import Note from '../../../components/ui/Note.vue'
import Seg from '../../../components/ui/Seg.vue'
import TextInput from '../../../components/ui/TextInput.vue'
import { t } from '../../../i18n'
import { ADMISSION, type User } from '../admin'
import { fmtDate as fmt } from '../userView'
import { roleHint, stateHint, useUserForm } from '../useUserForm'
import UserDeleteSection from './UserDeleteSection.vue'
import UserPasswordFields from './UserPasswordFields.vue'

const props = defineProps<{
  user: User | null
  meId: string
  users: readonly User[]
  pwMin: number
}>()
const emit = defineEmits<{ close: []; done: [msg: string] }>()

const u = props.user
const {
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
} = useUserForm(props, { done: (m) => emit('done', m), close: () => emit('close') })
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
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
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
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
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

    <UserPasswordFields
      v-model="e"
      :u="u"
      :made="made"
      @make-password="makePassword"
    />

    <UserDeleteSection
      v-if="u"
      v-model="e"
      :u="u"
      :me-id="meId"
      :busy="busy"
      @remove="remove"
    />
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
