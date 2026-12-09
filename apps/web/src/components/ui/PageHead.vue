<script setup lang="ts">
// 화면 머리 (spec 022 D-4, rule 2): the screen name (26 · 700) with one line under it on the left; on the right what
// steers the screen and its buttons, always in this order and shape: the month (`#month`, the 42px month box), the CSV
// button (`csv`: the bordered 42×42 icon button), a secondary button (`secondary`: outline, 120px, text only) and the one main
// button (`add`: brand, 120px; `soon`: drawn but not there yet). A page passes data, never its own buttons, so no page
// can restyle the head. On a phone the shell's head shows the name: the line, then the month and CSV on one row, then
// the buttons on the next, left-aligned. `help`: what the screen is for, as the ? tooltip after the name, never a
// sentence under it (the line under the name holds the screen's figures only).
import type { RouteLocationRaw } from 'vue-router'

import Button from './Button.vue'
import HelpButton from './HelpButton.vue'
import IconButton from './IconButton.vue'
import type { IconName } from './icons'
import SoonButton from './SoonButton.vue'

export interface HeadAction {
  label: string
  icon?: IconName
  to?: RouteLocationRaw
  disabled?: boolean
  testid?: string
  soon?: boolean
}
defineProps<{
  title: string
  desc?: string
  help?: string
  csv?: { label: string; testid?: string }
  add?: HeadAction | false | null
  secondary?: HeadAction | false | null
}>()
defineEmits<{ csv: []; add: []; secondary: [] }>()
</script>

<template>
  <header class="flex flex-wrap items-center justify-between gap-3.5 max-[760px]:gap-2.5">
    <div class="flex min-w-0 flex-col gap-1">
      <h1 class="m-0 text-26 leading-[1.25] font-bold tracking-[-0.02em] max-[760px]:hidden">
        {{ title
        }}<HelpButton
          v-if="help"
          class="align-[-3px]!"
          :text="help"
        />
      </h1>
      <p
        v-if="desc || $slots.desc"
        class="m-0 text-13 text-ink-3"
      >
        <slot name="desc">{{ desc }}</slot>
      </p>
    </div>
    <div
      v-if="$slots.month || csv || add || secondary"
      class="flex flex-wrap items-center justify-end gap-2 max-[760px]:flex-[1_1_100%] max-[760px]:justify-start"
    >
      <div
        v-if="$slots.month || csv"
        data-phm
        class="group/phm flex flex-wrap items-center gap-2 max-[760px]:flex-[1_1_100%] max-[760px]:flex-nowrap"
      >
        <slot name="month" />
        <IconButton
          v-if="csv"
          head
          icon="download"
          :label="csv.label"
          :data-testid="csv.testid"
          @click="$emit('csv')"
        />
      </div>
      <div
        v-if="add || secondary"
        :class="[
          'flex flex-wrap items-center gap-2',
          ($slots.month || csv) && 'max-[760px]:basis-full',
        ]"
      >
        <template v-if="secondary">
          <SoonButton
            v-if="secondary.soon"
            head
            >{{ secondary.label }}</SoonButton
          >
          <Button
            v-else
            head
            :to="secondary.to"
            :disabled="secondary.disabled"
            :data-testid="secondary.testid"
            @click="$emit('secondary')"
            >{{ secondary.label }}</Button
          >
        </template>
        <template v-if="add">
          <SoonButton
            v-if="add.soon"
            head
            pri
            :icon="add.icon"
            >{{ add.label }}</SoonButton
          >
          <Button
            v-else
            head
            kind="pri"
            :icon="add.icon"
            :to="add.to"
            :disabled="add.disabled"
            :data-testid="add.testid"
            @click="$emit('add')"
            >{{ add.label }}</Button
          >
        </template>
      </div>
    </div>
  </header>
</template>
