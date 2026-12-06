<script setup lang="ts">
import Button from '../../../components/ui/Button.vue'
import DangerBox from '../../../components/ui/DangerBox.vue'
import Field from '../../../components/ui/Field.vue'
import TextInput from '../../../components/ui/TextInput.vue'
import { t } from '../../../i18n'
import type { User } from '../admin'
import type { UserFormState } from '../useUserForm'

defineProps<{ u: User; meId: string; busy: boolean }>()
const emit = defineEmits<{ remove: [] }>()
const e = defineModel<UserFormState>({ required: true })
</script>

<template>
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
          @click="emit('remove')"
          >{{ t('admin.deleteBtn') }}</Button
        ></span
      >
    </template>
  </template>
</template>
