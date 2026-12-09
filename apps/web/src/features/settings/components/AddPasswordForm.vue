<script setup lang="ts">
import Button from '../../../components/ui/Button.vue'
import CopyRow from '../../../components/ui/CopyRow.vue'
import Field from '../../../components/ui/Field.vue'
import PasswordInput from '../../../components/ui/PasswordInput.vue'
import { t } from '../../../i18n'
import type { SecurityState } from '../useSecurityAccount'

defineProps<{ s: SecurityState }>()
</script>

<template>
  <form
    v-if="s.listed && !s.hasPassword() && s.me"
    data-scard
    class="group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    :aria-label="t('account.addPw')"
    data-testid="add-password"
    @submit.prevent="s.addPassword"
  >
    <div
      data-testid="sch"
      data-sch
      class="group/sch flex flex-wrap items-baseline justify-between gap-2"
    >
      <h2 class="m-0 text-15 font-bold">{{ t('account.addPw') }}</h2>
    </div>
    <span class="text-12 text-ink-3">{{
      s.passwordOn() ? t('account.addPwNote', { email: s.me.email }) : t('account.addPwOff')
    }}</span>
    <Field
      v-slot="{ id }"
      :label="t('account.newPw')"
      :hint="t('security.minLine', { min: s.minLength })"
    >
      <div
        data-setline
        class="flex items-center gap-2"
      >
        <PasswordInput
          :id="id"
          v-model="s.np.next"
          autocomplete="new-password"
          required
        /><Button
          :disabled="!s.passwordOn()"
          @click="s.generateNew"
          >{{ t('security.generate') }}</Button
        >
      </div>
    </Field>
    <div
      data-testid="field"
      v-if="s.made && s.np.next === s.made"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-1.5"
    >
      <span
        data-testid="field-label"
        class="m-0 block text-12 font-semibold text-label"
        >{{ t('security.generated') }}</span
      ><CopyRow
        :value="s.made"
        :label="t('security.copy')"
        :what="t('security.generated')"
      /><span class="text-12 text-ink-3">{{ t('security.generatedNote') }}</span>
    </div>
    <Field
      v-slot="{ id }"
      :label="t('account.newPwAgain')"
      ><PasswordInput
        :id="id"
        v-model="s.np.again"
        autocomplete="new-password"
        required
    /></Field>
    <span v-if="s.reauth"
      ><Button
        sm
        @click="s.signInAgain"
        >{{ t('account.signInAgain') }}</Button
      ></span
    >
    <div class="flex flex-wrap items-center gap-2 border-t border-t-line pt-3">
      <span class="min-w-0 grow" /><Button
        sm
        kind="pri"
        type="submit"
        :disabled="s.busy || !s.passwordOn()"
        >{{ t('account.addPwSubmit') }}</Button
      >
    </div>
  </form>
</template>
