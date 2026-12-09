<script setup lang="ts">
import type { LivingItem } from '@allot/core/data/types'
import { computed, toRefs } from 'vue'

import Chips from '../../../components/ui/Chips.vue'
import Field from '../../../components/ui/Field.vue'
import TextInput from '../../../components/ui/TextInput.vue'
import { t } from '../../../i18n'
import type { LivingForm } from '../useLivingForm'

// Step 1 of the 생활비 항목 dialog: 분류, 이름 and the pay method.
const props = defineProps<{ form: LivingForm }>()
// the dialog renders its steps only while it has an item
const edit = computed(() => props.form.edit as LivingItem)
const { kinds, kindModel, kindPick, kindText, clearKind, methodChips, method, clearMethod } =
  toRefs(props.form)
</script>

<template>
  <div
    data-testid="field"
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <span
      data-testid="field-label"
      id="lv-kind-l"
      class="m-0 block text-13 font-semibold text-label"
      >{{ t('budget.editor.kindLiving') }}</span
    >
    <Chips
      v-model="kindModel"
      :items="kinds"
      labelledby="lv-kind-l"
      clearable
      data-testid="lv-kind"
      @clear="clearKind"
    />
    <TextInput
      v-if="kindPick.id === 'other'"
      v-model="kindText"
      autocomplete="off"
      :placeholder="t('budget.editor.kindOther')"
      :aria-label="t('budget.editor.kindOther')"
      data-testid="lv-kind-other"
    />
  </div>
  <Field
    class="gap-2!"
    v-slot="{ id }"
    :label="t('budget.editor.name')"
    req
  >
    <TextInput
      :id="id"
      v-model="edit.name"
      autocomplete="off"
      :placeholder="t('budget.editor.namePhLiving')"
      data-testid="lv-name"
    />
  </Field>
  <div
    data-testid="field"
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <span
      data-testid="field-label"
      id="lv-pm-l"
      class="m-0 block text-13 font-semibold text-label"
      >{{ t('budget.editor.payMethod') }}
      <span class="font-medium text-ink-3">{{ t('kit.optional') }}</span></span
    >
    <Chips
      v-model="method"
      :items="methodChips"
      labelledby="lv-pm-l"
      clearable
      data-testid="lv-method"
      @clear="clearMethod"
    />
    <span class="m-0 text-13 leading-[1.45] text-ink-3">{{
      t('budget.editor.payMethodHint')
    }}</span>
  </div>
</template>
