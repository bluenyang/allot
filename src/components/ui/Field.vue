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
  <div class="fld">
    <label
      v-if="!asButton"
      class="lbl"
      :for="id"
      :id="lid"
      >{{ label }}
      <span
        v-if="req"
        class="req"
        >*</span
      ><span
        v-if="opt"
        class="opt"
        >{{ t('kit.optional') }}</span
      ><HelpButton
        v-if="asHelp"
        :text="hint!"
    /></label>
    <span
      v-else
      class="lbl"
      :id="lid"
      >{{ label }}
      <span
        v-if="req"
        class="req"
        >*</span
      ><span
        v-if="opt"
        class="opt"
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
      class="vh"
      >{{ hint }}</span
    >
    <span
      v-else-if="hint"
      :id="hid"
      class="hint"
      :style="hintTone ? { color: hintTone } : undefined"
      ><slot name="hint">{{ hint }}</slot></span
    >
  </div>
</template>
