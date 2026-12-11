<script setup lang="ts">
import { groupOf } from '@allot/core/calc'
import type { Account } from '@allot/core/data/types'
import { computed, toRefs } from 'vue'

import Chips from '../../../components/ui/Chips.vue'
import Field from '../../../components/ui/Field.vue'
import HelpButton from '../../../components/ui/HelpButton.vue'
import IconPicker from '../../../components/ui/IconPicker.vue'
import Note from '../../../components/ui/Note.vue'
import TagColorPicker from '../../../components/ui/TagColorPicker.vue'
import TextInput from '../../../components/ui/TextInput.vue'
import { t, type MessageKey } from '../../../i18n'
import type { AccountForm } from '../useAccountForm'

// Step 1 (기본 정보), first part: 종류, name, icon and the product kind. The state is the dialog's form.
const props = defineProps<{ form: AccountForm; initial: Account | null }>()
const {
  group,
  isPay,
  uses,
  useModel,
  leaves,
  icon,
  iconDef,
  kinds,
  kindModel,
  kindPick,
  kindText,
  limitFilled,
  clearKind,
} = toRefs(props.form)
// the dialog renders its steps only while it has an item
const edit = computed(() => props.form.edit as Account)
</script>

<template>
  <div
    data-testid="field"
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <span
      data-testid="field-label"
      id="ac-use-l"
      class="m-0 block text-13 font-semibold text-label"
      >{{ t('accounts.editor.use')
      }}<span
        class="text-warn-ink"
        aria-hidden="true"
        >*</span
      >
      <HelpButton
        :text="
          group
            ? `${t('accounts.editor.useTip')}\n${t('accounts.editor.useItem')}`
            : t('accounts.editor.useTip')
        "
      />
    </span>
    <Chips
      v-model="useModel"
      :items="uses"
      labelledby="ac-use-l"
      data-testid="ac-use"
    />
    <span
      v-if="isPay"
      class="m-0 text-13 leading-[1.45] text-ink-3"
      >{{ t('accounts.editor.usePay') }}</span
    >
  </div>
  <Note
    v-if="leaves"
    warn
    data-testid="ac-leaves"
    >{{
      t('accounts.editor.leaveItem', {
        cat: t(`budget.${groupOf(props.initial)}.cat` as MessageKey),
      })
    }}</Note
  >
  <Field
    class="gap-2!"
    v-slot="{ id }"
    :label="t('payroll.account')"
    req
  >
    <TextInput
      :id="id"
      v-model="edit.name"
      autocomplete="off"
      :placeholder="
        group
          ? t(group === 'saving' ? 'budget.editor.namePhSaving' : 'budget.editor.namePhInvest')
          : undefined
      "
      data-testid="ac-name"
    />
  </Field>
  <Field
    class="gap-2!"
    :label="t('kit.icon')"
    as-button
  >
    <IconPicker
      v-model="icon"
      :def="iconDef"
      can-def
      :note="t('fa.acc.iconNote')"
      @def="edit.icon = null"
    />
  </Field>
  <Field
    class="gap-2!"
    :label="t('tagColor.label')"
    :hint="t('tagColor.hint')"
    as-button
  >
    <TagColorPicker
      :model-value="edit.color ?? null"
      :label="t('tagColor.label')"
      @update:model-value="edit.color = $event"
    />
  </Field>
  <div
    data-testid="field"
    v-if="group"
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <span
      data-testid="field-label"
      id="bi-kind-l"
      class="m-0 block text-13 font-semibold text-label"
      >{{ t(group === 'saving' ? 'budget.editor.kindSaving' : 'budget.editor.kindInvest') }}</span
    >
    <Chips
      :key="group"
      v-model="kindModel"
      :items="kinds"
      labelledby="bi-kind-l"
      clearable
      data-testid="bi-kind"
      @clear="clearKind"
    />
    <TextInput
      v-if="kindPick.id === 'other'"
      v-model="kindText"
      autocomplete="off"
      :placeholder="t('budget.editor.kindOther')"
      data-testid="bi-kind-other"
      :aria-label="t('budget.editor.kindOther')"
    />
    <span
      v-if="limitFilled"
      class="m-0 text-13 leading-[1.45] text-ink-3"
      >{{ t('budget.editor.limitFilled', { kind: limitFilled }) }}</span
    >
  </div>
</template>
