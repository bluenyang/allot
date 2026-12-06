<script setup lang="ts">
// 입력칸 묶음 (board .fld): the label above (12 · 600; in a dialog 13), required * or (선택), the hint below.
// The slot gets the control's id (`for`), the hint's id (aria-describedby) and the label's id (aria-labelledby for
// drawn controls that are buttons). A long hint (an explanation, over LONG characters) is not a paragraph under the
// field: it is the ? help after the label (the user's rule, 2026-12-06), still the control's description for a screen
// reader. A short hint, or one in a tone (a warning), stays under the field.
import { computed } from 'vue'

import { t } from '../../i18n'
import { uid } from './float'
import HelpButton from './HelpButton.vue'

const LONG = 40
const props = defineProps<{
  label: string
  req?: boolean
  opt?: boolean
  hint?: string
  hintTone?: string
  asButton?: boolean
}>()
const id = uid('f')
const lid = `${id}-l`
const hid = props.hint ? `${id}-h` : undefined
const asHelp = computed(() => !!props.hint && !props.hintTone && props.hint.length > LONG)
</script>

<template>
  <div
    data-testid="field"
    data-fld
    class="group/fld flex min-w-0 flex-col gap-1.5 group-data-adlg/adlg:gap-2 group-data-dlg/dlg:gap-2"
  >
    <label
      v-if="!asButton"
      data-testid="field-label"
      class="m-0 block text-12 font-semibold text-label group-data-dlg/dlg:text-13 group-data-lbody/lbody:text-13"
      :for="id"
      :id="lid"
      >{{ label }}
      <span
        v-if="req"
        class="text-warn-ink"
        >*</span
      ><span
        v-if="opt"
        class="font-medium text-ink-3"
        >{{ t('kit.optional') }}</span
      ><HelpButton
        v-if="asHelp"
        :text="hint!"
    /></label>
    <span
      v-else
      data-testid="field-label"
      class="m-0 block text-12 font-semibold text-label group-data-dlg/dlg:text-13 group-data-lbody/lbody:text-13"
      :id="lid"
      >{{ label }}
      <span
        v-if="req"
        class="text-warn-ink"
        >*</span
      ><span
        v-if="opt"
        class="font-medium text-ink-3"
        >{{ t('kit.optional') }}</span
      ><HelpButton
        v-if="asHelp"
        :text="hint!"
    /></span>
    <slot
      :id="id"
      :lid="lid"
      :hid="hid"
    />
    <span
      v-if="hint && asHelp"
      :id="hid"
      class="sr-only"
      >{{ hint }}</span
    >
    <span
      :class="hintTone ? hintTone : undefined"
      v-else-if="hint"
      :id="hid"
      class="text-12 text-ink-3 group-data-dlg/dlg:m-0 group-data-dlg/dlg:text-13 group-data-dlg/dlg:leading-[1.45] group-data-pc2l/pc2l:text-13"
      ><slot name="hint">{{ hint }}</slot></span
    >
  </div>
</template>
