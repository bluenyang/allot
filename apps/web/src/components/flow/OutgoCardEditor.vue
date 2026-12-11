<script setup lang="ts">
import type { OutgoCard } from '@allot/core/data/types'

import DeleteAskDialog from '../../features/flow/dialogs/components/DeleteAskDialog.vue'
import { useOutgoCardEditor } from '../../features/flow/dialogs/useOutgoCardEditor'
// 지출 카드 추가·수정 (spec 019 S-35, W-20; 0.1.10 rebuild in the kit's large dialog): a bundle of what goes out, attached to
// the card it was opened from — an account card, the pay card or an income card (its source, shown, not changed here).
// Kind 정기지출 (subscriptions, living items) or 일반지출 (spendings, credit cards): the items as check boxes (CheckList) —
// one already in another outgo card cannot be ticked and says which card holds it, one paid from another account cannot
// be ticked and says which (the user's two rules; the API refuses them too). 예적금: one account, the card shows what goes
// into it. Name* and icon (none = the kind's). useEditor; the API's message is shown. Delete asks first.
// State: features/flow/dialogs/useOutgoCardEditor.ts.
import { t } from '../../i18n'
import Button from '../ui/Button.vue'
import CheckList from '../ui/CheckList.vue'
import DangerBox from '../ui/DangerBox.vue'
import Dialog from '../ui/Dialog.vue'
import Dropdown from '../ui/Dropdown.vue'
import Field from '../ui/Field.vue'
import HelpButton from '../ui/HelpButton.vue'
import IconPicker from '../ui/IconPicker.vue'
import Note from '../ui/Note.vue'
import ReadValue from '../ui/ReadValue.vue'
import Seg from '../ui/Seg.vue'
import TagColorPicker from '../ui/TagColorPicker.vue'
import TextInput from '../ui/TextInput.vue'

const props = defineProps<{
  initial: OutgoCard | null
  source?: { accountId?: string; income?: string }
}>()
const emit = defineEmits<{ close: [] }>()

const {
  ed,
  edit,
  isNew,
  title,
  KINDS,
  kind,
  iconDef,
  icon,
  sourceText,
  groups,
  TICKED,
  save,
  depositOpts,
  deposit,
  askDel,
  confirmDelete,
} = useOutgoCardEditor(props, emit)
</script>

<template>
  <Dialog
    v-if="edit"
    :title="title"
    :hint="t('flow.ocEd.desc')"
    :width="680"
    data-testid="outgo-editor"
    @close="ed.close"
  >
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('flow.ocEd.name')"
      req
      ><TextInput
        :id="id"
        v-model="edit.name"
        autocomplete="off"
        :maxlength="60"
        data-testid="oc-name"
    /></Field>
    <Field
      class="gap-2!"
      :label="t('kit.icon')"
      as-button
    >
      <IconPicker
        v-model="icon"
        :def="iconDef"
        can-def
        :note="t('fa.oc.iconNote')"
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
    <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
      <div
        data-testid="field"
        data-fld
        class="group/fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="oc-kind-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('flow.ocEd.kind') }}</span
        >
        <Seg
          class="flex! w-full!"
          v-model="kind"
          :items="KINDS"
          labelledby="oc-kind-l"
          data-testid="outgo-kind"
        />
      </div>
      <Field
        class="gap-2!"
        :label="t('flow.ocEd.source')"
        as-button
      >
        <ReadValue data-testid="outgo-source">{{ sourceText }}</ReadValue>
      </Field>
    </div>
    <Field
      class="gap-2!"
      v-if="edit.kind === 'deposit'"
      v-slot="{ id, lid }"
      :label="t('flow.ocEd.deposit')"
      req
      :hint="t('flow.ocEd.depositHint')"
      as-button
    >
      <Dropdown
        :id="id"
        v-model="deposit"
        :options="depositOpts"
        :title="t('flow.ocEd.deposit')"
        full
        :labelledby="lid"
        data-testid="oc-dep"
      />
    </Field>
    <div
      data-testid="field"
      v-else
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('flow.ocEd.items') }}<HelpButton :text="t('flow.ocEd.itemsHint')"
      /></span>
      <div
        data-testid="field"
        v-for="g in groups"
        :key="g.type"
        data-fld
        class="group/fld mt-1.5 flex min-w-0 flex-col gap-2"
        :data-group="g.type"
      >
        <span
          data-testid="field-label"
          :id="`oc-g-${g.type}`"
          class="m-0 m-0! block text-13 font-semibold text-ink-3! text-label"
          >{{ t(`flow.ocEd.group.${g.type}`) }}</span
        >
        <span
          v-if="!g.rows.length"
          class="m-0 text-13 leading-[1.45] text-ink-3"
          >{{ t('flow.ocEd.noItems') }}</span
        >
        <CheckList
          v-else
          v-model="TICKED[g.type].value"
          :items="g.rows"
          :labelledby="`oc-g-${g.type}`"
          data-testid="outgo-items"
        />
      </div>
    </div>
    <DangerBox
      v-if="!isNew"
      :title="t('fa.oc.deleteHead')"
      :text="t('fa.oc.deleteText')"
    >
      <Button
        sm
        kind="bad"
        icon="trash"
        @click="askDel = true"
        >{{ t('common.delete') }}</Button
      >
    </DangerBox>
    <Note
      v-if="ed.error.value"
      warn
      role="alert"
      >{{ ed.error.value }}</Note
    >
    <template #foot>
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="ed.close"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="pri"
        :disabled="ed.busy.value"
        @click="save"
        >{{ t('common.save') }}</Button
      >
    </template>
  </Dialog>

  <DeleteAskDialog
    v-if="askDel && edit && props.initial"
    :name="props.initial.name"
    :keep-label="t('fa.keep')"
    :busy="ed.busy.value"
    @close="askDel = false"
    @confirm="confirmDelete"
  />
</template>
