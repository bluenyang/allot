<script setup lang="ts">
// 줄 동작 (spec 022 rule 6): the actions at the right end of a table row or a list row. Every action is an icon button
// (32px) with its name in the drawn tooltip (보기 = chev-r, 되돌리기 = undo, 관리 = sliders, 고치기 = pencil, 실제 금액 =
// receipt). The one main text action of a row (실수령 추가 or the like) goes in `primary`: its own slot before the icons,
// never mixed into them. `slots` keeps the icon zone as wide as that many icons, so a row with fewer does not move the
// columns. An item with `to` is a link (a router link drawn as the icon button).
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import { vTip } from '../../lib/tooltip'
import Button from './Button.vue'
import Icon from './Icon.vue'
import IconButton from './IconButton.vue'
import type { IconName } from './icons'

export interface RowAct {
  icon: IconName
  label: string
  /** a tooltip other than the name (why it is off) */
  tip?: string
  kind?: 'pri' | 'danger'
  disabled?: boolean
  to?: RouteLocationRaw
  testid?: string
  onClick?: () => void
}
export interface RowPrimary {
  label: string
  icon?: IconName
  disabled?: boolean
  testid?: string
  onClick?: () => void
}

defineProps<{
  items?: readonly (RowAct | false | null | undefined)[]
  primary?: RowPrimary | false | null
  slots?: number
}>()
</script>

<template>
  <span class="racts">
    <span
      v-if="primary"
      class="rap"
      ><Button
        sm
        kind="pri"
        :icon="primary.icon"
        :disabled="primary.disabled"
        :data-testid="primary.testid"
        @click.stop="primary.onClick?.()"
        >{{ primary.label }}</Button
      ></span
    >
    <span
      class="rai"
      :style="slots ? { minWidth: `${slots * 34 - 2}px` } : undefined"
    >
      <template
        v-for="(a, i) in items ?? []"
        :key="i"
      >
        <template v-if="a">
          <RouterLink
            v-if="a.to"
            v-tip="a.tip ?? a.label"
            :to="a.to"
            :class="['ib', 'sm', a.kind]"
            :aria-label="a.label"
            :data-testid="a.testid"
            ><Icon :name="a.icon"
          /></RouterLink>
          <IconButton
            v-else
            sm
            :icon="a.icon"
            :label="a.label"
            :tip="a.tip"
            :kind="a.kind"
            :disabled="a.disabled"
            :data-testid="a.testid"
            @click.stop="a.onClick?.()"
          />
        </template>
      </template>
    </span>
  </span>
</template>
