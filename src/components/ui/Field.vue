<script setup lang="ts">
// 입력칸 묶음 (board .fld): the label above (12 · 600; in a dialog 13), required * or (선택), the hint below.
// The slot gets the control's id (`for`), the hint's id (aria-describedby) and the label's id (aria-labelledby for
// drawn controls that are buttons).
import { uid } from './float'
import { t } from '../../i18n'

const props = defineProps<{ label: string; req?: boolean; opt?: boolean; hint?: string; hintTone?: string; asButton?: boolean }>()
const id = uid('f')
const lid = `${id}-l`
const hid = props.hint ? `${id}-h` : undefined
</script>

<template>
  <div class="fld">
    <label v-if="!asButton" class="lbl" :for="id" :id="lid">{{ label }} <span v-if="req" class="req">*</span><span v-if="opt" class="opt">{{ t('kit.optional') }}</span></label>
    <span v-else class="lbl" :id="lid">{{ label }} <span v-if="req" class="req">*</span><span v-if="opt" class="opt">{{ t('kit.optional') }}</span></span>
    <slot :id="id" :lid="lid" :hid="hid" />
    <span v-if="hint" :id="hid" class="hint" :style="hintTone ? { color: hintTone } : undefined"><slot name="hint">{{ hint }}</slot></span>
  </div>
</template>
