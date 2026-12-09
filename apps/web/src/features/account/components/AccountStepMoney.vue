<script setup lang="ts">
import { toRefs } from 'vue'

import Field from '../../../components/ui/Field.vue'
import HelpButton from '../../../components/ui/HelpButton.vue'
import MoneyInput from '../../../components/ui/MoneyInput.vue'
import Seg from '../../../components/ui/Seg.vue'
import TextArea from '../../../components/ui/TextArea.vue'
import { t } from '../../../i18n'
import type { AccountForm } from '../useAccountForm'

// Step 2 (돈), common part: buffer, goal, yearly limit, 언제부터 and memo.
const props = defineProps<{ form: AccountForm }>()
const { group, buffer, goal, limit, limitFilled, fromSel, fromOpts, note } = toRefs(props.form)
</script>

<template>
  <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
    <div
      data-testid="field"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('accounts.editor.buffer') }}
        <HelpButton :text="t('accounts.editor.bufferTip')" />
      </span>
      <MoneyInput
        v-model="buffer"
        :label="t('accounts.editor.buffer')"
        data-testid="ac-buffer"
      />
      <span class="m-0 text-13 leading-[1.45] text-ink-3">{{
        t('accounts.editor.bufferHint')
      }}</span>
    </div>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('accounts.editor.goal')"
      opt
      :hint="t('accounts.editor.goalHint')"
    >
      <MoneyInput
        :id="id"
        v-model="goal"
        data-testid="ac-goal"
      />
    </Field>
  </div>
  <div
    data-testid="field"
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <span
      data-testid="field-label"
      class="m-0 block text-13 font-semibold text-label"
      ><label for="ac-limit">{{ t('accounts.editor.annualLimit') }}</label> <span
        class="font-medium text-ink-3"
        >{{ t('kit.optional') }}</span
      >
      <HelpButton :text="t('budget.editor.limitTip')" />
    </span>
    <MoneyInput
      id="ac-limit"
      v-model="limit"
      data-testid="ac-limit"
    />
    <span class="m-0 text-13 leading-[1.45] text-ink-3">{{
      limitFilled
        ? t('budget.editor.limitFilled', { kind: limitFilled })
        : t('accounts.editor.limitHint')
    }}</span>
  </div>
  <div
    data-testid="field"
    v-if="group"
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <span
      data-testid="field-label"
      id="bi-from-l"
      class="m-0 block text-13 font-semibold text-label"
      >{{ t('budget.editor.from') }}</span
    >
    <Seg
      class="flex! w-full!"
      v-model="fromSel"
      :items="fromOpts"
      labelledby="bi-from-l"
      data-testid="bi-from"
    />
    <span class="m-0 text-13 leading-[1.45] text-ink-3">{{ t('budget.v.fromHint') }}</span>
  </div>
  <Field
    class="gap-2!"
    v-slot="{ id }"
    :label="t('accounts.editor.note')"
    opt
    ><TextArea
      :id="id"
      v-model="note"
      :placeholder="group ? t('budget.editor.notePh') : undefined"
      data-testid="ac-note"
  /></Field>
</template>
