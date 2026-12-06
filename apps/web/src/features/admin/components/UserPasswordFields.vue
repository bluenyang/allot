<script setup lang="ts">
import Button from '../../../components/ui/Button.vue'
import CopyRow from '../../../components/ui/CopyRow.vue'
import Field from '../../../components/ui/Field.vue'
import PasswordInput from '../../../components/ui/PasswordInput.vue'
import { t } from '../../../i18n'
import type { User } from '../admin'
import type { UserFormState } from '../useUserForm'

// `u` is the account being managed (null for a new account).
defineProps<{ u: User | null; made: string }>()
const emit = defineEmits<{ makePassword: [] }>()
const e = defineModel<UserFormState>({ required: true })
</script>

<template>
  <Field
    class="gap-2!"
    v-if="e.typePw"
    v-slot="{ id }"
    :label="u ? t('admin.newPw') : t('admin.tempPw')"
    :hint="u ? t('admin.newPwHint') : t('admin.tempPwNote')"
  >
    <div
      data-setline
      class="flex items-center gap-2"
    >
      <PasswordInput
        :id="id"
        v-model="e.password"
        autocomplete="new-password"
      /><Button @click="emit('makePassword')">{{ t('security.generate') }}</Button>
    </div>
  </Field>
  <div
    data-testid="field"
    v-else-if="!u"
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <div
      data-setline
      class="flex flex-wrap items-center gap-2"
    >
      <span class="min-w-0 grow">{{ t('admin.noPwBox') }}</span
      ><Button
        sm
        kind="ghost"
        @click="e.typePw = true"
        >{{ t('admin.pickPw') }}</Button
      ><Button
        sm
        kind="ghost"
        @click="emit('makePassword')"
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
      @click="emit('makePassword')"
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
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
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
</template>
