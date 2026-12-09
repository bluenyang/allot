<script setup lang="ts">
// 설정 › 로그인·보안 (spec 006 S-1, S-11, spec 016 S-5; spec 022: the design's cards). 내 정보 (e-mail, name, role, the
// admin link), 로그인 방식 (the linked ones with 해제 — asked first, never the last one — and 연결 for the methods not
// linked yet), 비밀번호 추가 for an account that signs in externally only, 비밀번호 바꾸기 (with the generator and the
// server's minimum), 로그인한 기기 (SessionsCard) and 2단계 인증 (no feature yet: 준비 중). Every call is the one the screen
// before made; the server checks each again. The cards and the calls live in features/settings.
import AddPasswordForm from '../../features/settings/components/AddPasswordForm.vue'
import ChangePasswordForm from '../../features/settings/components/ChangePasswordForm.vue'
import MethodsCard from '../../features/settings/components/MethodsCard.vue'
import MyInfoCard from '../../features/settings/components/MyInfoCard.vue'
import TwoFactorCard from '../../features/settings/components/TwoFactorCard.vue'
import { useSecurityAccount } from '../../features/settings/useSecurityAccount'
import { t } from '../../i18n'
import Button from '../ui/Button.vue'
import Dialog from '../ui/Dialog.vue'
import Note from '../ui/Note.vue'
import SessionsCard from './SessionsCard.vue'

const s = useSecurityAccount()
</script>

<template>
  <div class="flex flex-col gap-4">
    <Note
      v-if="s.error"
      warn
      role="alert"
      >{{ s.error }}</Note
    >

    <MyInfoCard :s="s" />

    <MethodsCard :s="s" />

    <AddPasswordForm :s="s" />

    <ChangePasswordForm :s="s" />

    <SessionsCard />

    <TwoFactorCard />

    <Dialog
      v-if="s.unlinking"
      :title="t('account.confirmUnlink', { name: s.nameOf(s.unlinking.providerId) })"
      :width="480"
      @close="s.unlinking = null"
    >
      <Note>{{ t('settings.d22.unlinkNote') }}</Note>
      <template #foot>
        <span class="grow" />
        <Button
          sm
          kind="ghost"
          @click="s.unlinking = null"
          >{{ t('common.cancel') }}</Button
        >
        <Button
          sm
          kind="bad"
          :disabled="s.busy"
          data-testid="unlink-ok"
          @click="s.unlink"
          >{{ t('account.unlink') }}</Button
        >
      </template>
    </Dialog>
  </div>
</template>
