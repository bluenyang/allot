<script setup lang="ts">
import type { Account } from '@allot/core/data/types'
import { computed, toRefs } from 'vue'

import Field from '../../../components/ui/Field.vue'
import ReadValue from '../../../components/ui/ReadValue.vue'
import TextInput from '../../../components/ui/TextInput.vue'
import { t } from '../../../i18n'
import type { AccountForm } from '../useAccountForm'

// Step 1 (기본 정보), second part: bank, last 4 digits, memo, money in / out and what the account receives.
const props = defineProps<{ form: AccountForm }>()
const { group, bank, last4, memo, receives } = toRefs(props.form)
const edit = computed(() => props.form.edit as Account)
</script>

<template>
  <div
    data-testid="field"
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t(group === 'invest' ? 'budget.editor.bankInvest' : 'accounts.editor.bank')"
        opt
      >
        <TextInput
          :id="id"
          v-model="bank"
          autocomplete="off"
          :placeholder="
            group
              ? t(group === 'saving' ? 'budget.editor.bankPh' : 'budget.editor.bankPhInvest')
              : undefined
          "
          data-testid="ac-bank"
        />
      </Field>
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('accounts.editor.last4')"
        opt
      >
        <TextInput
          :id="id"
          v-model="last4"
          inputmode="numeric"
          autocomplete="off"
          :placeholder="t('accounts.editor.last4Ph')"
          data-testid="ac-last4"
        />
      </Field>
    </div>
    <span class="m-0 text-13 leading-[1.45] text-ink-3">{{ t('accounts.editor.bankHint') }}</span>
  </div>
  <Field
    class="gap-2!"
    v-slot="{ id }"
    :label="t('accounts.editor.memo')"
    opt
    :hint="t('accounts.editor.memoHint')"
  >
    <TextInput
      :id="id"
      v-model="memo"
      autocomplete="off"
      data-testid="ac-role"
    />
  </Field>
  <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('payroll.inflow')"
      opt
    >
      <TextInput
        :id="id"
        v-model="edit.inflow"
        autocomplete="off"
        data-testid="ac-in"
      />
    </Field>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('payroll.outflow')"
      opt
    >
      <TextInput
        :id="id"
        v-model="edit.outflow"
        autocomplete="off"
        data-testid="ac-out"
      />
    </Field>
  </div>
  <Field
    class="gap-2!"
    v-if="edit.id"
    :label="t('accounts.editor.receives')"
    :hint="t('accounts.editor.receivesHint')"
    as-button
  >
    <ReadValue
      >{{
        receives.length ? receives.map((x) => x.name).join(', ') : t('accounts.editor.receivesNone')
      }}
    </ReadValue>
  </Field>
</template>
