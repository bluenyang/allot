<script setup lang="ts">
// 준비 중 버튼 (spec 022 R-6): an action the design draws that has no feature behind it yet. It keeps a button's place and
// shape (plain or pri, sm) so nothing moves when the feature comes, but it cannot be pressed (disabled, greyed) and
// carries the 준비 중 badge; its name says so too.
import Icon from './Icon.vue'
import type { IconName } from './icons'
import { t } from '../../i18n'

defineProps<{ icon?: IconName; sm?: boolean; pri?: boolean }>()
</script>

<template>
  <button type="button" :class="['btn', 'soonbtn', { sm, pri }]" disabled aria-disabled="true">
    <Icon v-if="icon" :name="icon" /><span><slot /></span><span class="soonb">{{ t('shell.soon') }}</span>
  </button>
</template>
