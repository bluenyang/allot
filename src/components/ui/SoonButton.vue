<script setup lang="ts">
import { computed } from 'vue'

import { t } from '../../i18n'
import { ELL, vEll } from '../../lib/ell'
import { vTip } from '../../lib/tooltip'
// 준비 중 버튼 (spec 022 R-6): an action the design draws that has no feature behind it yet. It keeps a button's place and
// shape (plain or pri, sm) so nothing moves when the feature comes, but it cannot be pressed (disabled, greyed) and
// carries the 준비 중 badge; its name says so too. `head`: in a page head (120px): the badge goes into the tooltip
// and the name, the dashed outline still says it is not there yet.
import Icon from './Icon.vue'
import type { IconName } from './icons'

const props = defineProps<{ icon?: IconName; sm?: boolean; pri?: boolean; head?: boolean }>()
// A button that is not there yet: dashed, faint, never pressable (the `Soon` label is its reason). Same shapes as Button.
const BASE =
  'inline-flex cursor-default items-center justify-center gap-1.5 border border-dashed py-0 whitespace-nowrap text-ink-3 no-underline [&_.ic]:size-4 [.dlg_&]:h-10'
const COLOUR = computed(() =>
  props.pri ? 'border-line bg-soft' : 'border-line bg-card hover:bg-hover',
)
</script>

<template>
  <span
    v-if="head"
    v-tip="t('shell.soon')"
    class="inline-flex"
    ><button
      type="button"
      :class="[BASE, 'h-10.5 w-30 flex-none overflow-hidden rounded-ctl px-3', COLOUR]"
      disabled
      aria-disabled="true"
    >
      <Icon
        v-if="icon"
        :name="icon"
      /><span
        v-ell
        :class="[ELL, 'min-w-0']"
        ><slot /></span
      ><span class="absolute size-px overflow-hidden whitespace-nowrap [clip:rect(0_0_0_0)]">{{
        t('shell.soon')
      }}</span>
    </button></span
  >
  <button
    v-else
    type="button"
    :class="[BASE, sm ? 'h-8.5 rounded-[8px] px-3 text-13' : 'h-10.5 rounded-ctl px-4', COLOUR]"
    disabled
    aria-disabled="true"
  >
    <Icon
      v-if="icon"
      :name="icon"
    /><span><slot /></span
    ><span
      class="rounded-full bg-soft px-1.75 py-0.25 text-11 font-semibold whitespace-nowrap text-ink-3"
      >{{ t('shell.soon') }}</span
    >
  </button>
</template>
