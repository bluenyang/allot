<script setup lang="ts">
import { t } from '../../i18n'
import { vEll } from '../../lib/ell'
import { vTip } from '../../lib/tooltip'
// 준비 중 버튼 (spec 022 R-6): an action the design draws that has no feature behind it yet. It keeps a button's place and
// shape (plain or pri, sm) so nothing moves when the feature comes, but it cannot be pressed (disabled, greyed) and
// carries the 준비 중 badge; its name says so too. `head`: in a page head (120px): the badge goes into the tooltip
// and the name, the dashed outline still says it is not there yet.
import Icon from './Icon.vue'
import type { IconName } from './icons'

defineProps<{ icon?: IconName; sm?: boolean; pri?: boolean; head?: boolean }>()
</script>

<template>
  <span
    v-if="head"
    v-tip="t('shell.soon')"
    class="soonwrap"
    ><button
      type="button"
      :class="['btn', 'soonbtn', 'head', { pri }]"
      disabled
      aria-disabled="true"
    >
      <Icon
        v-if="icon"
        :name="icon"
      /><span
        v-ell
        class="bl"
        ><slot /></span
      ><span class="vh">{{ t('shell.soon') }}</span>
    </button></span
  >
  <button
    v-else
    type="button"
    :class="['btn', 'soonbtn', { sm, pri }]"
    disabled
    aria-disabled="true"
  >
    <Icon
      v-if="icon"
      :name="icon"
    /><span><slot /></span><span class="soonb">{{ t('shell.soon') }}</span>
  </button>
</template>
