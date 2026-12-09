<script setup lang="ts">
import Button from '../../../../components/ui/Button.vue'
import DangerBox from '../../../../components/ui/DangerBox.vue'
import Field from '../../../../components/ui/Field.vue'
import MonthPicker from '../../../../components/ui/MonthPicker.vue'
import TextArea from '../../../../components/ui/TextArea.vue'
// The second step of TargetEditor: the memo, the months the target sends in, and its delete box.
import { t } from '../../../../i18n'

defineProps<{ now: string; showMonths: boolean; isNew: boolean }>()
const emit = defineEmits<{ delete: [] }>()
const note = defineModel<string>('note', { required: true })
const from = defineModel<string>('from', { required: true })
const stop = defineModel<string>('stop', { required: true })
</script>

<template>
  <Field
    class="gap-2!"
    v-slot="{ id }"
    :label="t('payroll.note')"
    opt
    ><TextArea
      :id="id"
      v-model="note"
      data-testid="tg-note"
  /></Field>
  <div
    data-testid="field"
    v-if="showMonths"
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <div
      class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[repeat(2,_minmax(0,_1fr))]"
    >
      <Field
        class="gap-2!"
        :label="t('flow.range.from')"
        opt
        as-button
        ><MonthPicker
          v-model="from"
          :now="now"
          field
          clearable
          :placeholder="t('common.noMonth')"
          :group="t('flow.range.from')"
          data-testid="tg-from"
      /></Field>
      <Field
        class="gap-2!"
        :label="t('flow.range.stop')"
        opt
        as-button
        ><MonthPicker
          v-model="stop"
          :now="now"
          field
          clearable
          :placeholder="t('common.noMonth')"
          :group="t('flow.range.stop')"
          data-testid="tg-stop"
      /></Field>
    </div>
    <span class="m-0 text-13 leading-[1.45] text-ink-3">{{ t('flow.range.hint') }}</span>
  </div>
  <DangerBox
    v-if="!isNew"
    :title="t('fd.target.delHead')"
    :text="t('fd.target.delText')"
  >
    <Button
      sm
      kind="bad"
      icon="trash"
      @click="emit('delete')"
      >{{ t('common.delete') }}</Button
    >
  </DangerBox>
</template>
