<script setup lang="ts">
// 섹션 메뉴 (spec 022 D-3, the design's 설정 메뉴): the sections of a screen as a vertical list in a card beside the
// content (desktop) and as a row of round buttons that scrolls sideways (phone). Each section is an address (a router
// link, aria-current="page" on the one shown). A section with no feature behind it yet is shown greyed with the 준비 중
// badge and cannot be pressed (aria-disabled).
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import { t } from '../../i18n'
import Icon from './Icon.vue'
import type { IconName } from './icons'

export interface SectionItem {
  id: string
  label: string
  icon: IconName
  to?: RouteLocationRaw
  soon?: boolean
}
defineProps<{ items: readonly SectionItem[]; current: string; label: string }>()
// An item: a row of the side menu; a pill on a phone (the menu scrolls sideways there).
const ITEM =
  'flex h-10 items-center gap-2.5 rounded-ctl px-3 py-0 text-14 whitespace-nowrap no-underline max-[760px]:h-9.5 max-[760px]:flex-none max-[760px]:rounded-full max-[760px]:border max-[760px]:px-3.5 max-[760px]:text-13 max-[760px]:**:data-ic:hidden'
</script>

<template>
  <nav
    data-testid="section-nav"
    class="sticky top-17 flex max-w-60 flex-[1_1_200px] flex-col gap-0.5 self-start rounded-card border border-line bg-card p-2 max-[760px]:static max-[760px]:-mx-4 max-[760px]:my-0 max-[760px]:w-full max-[760px]:max-w-none max-[760px]:flex-[1_1_100%] max-[760px]:[scrollbar-width:none] max-[760px]:flex-row max-[760px]:gap-1.5 max-[760px]:overflow-x-auto max-[760px]:rounded-none max-[760px]:border-0 max-[760px]:bg-transparent max-[760px]:px-4 max-[760px]:pt-0 max-[760px]:pb-0.5"
    :aria-label="label"
  >
    <template
      v-for="x in items"
      :key="x.id"
    >
      <span
        v-if="x.soon || !x.to"
        :class="[
          ITEM,
          'cursor-default font-medium text-ink-3 max-[760px]:border-line max-[760px]:bg-card',
        ]"
        aria-disabled="true"
        :aria-label="`${x.label} · ${t('shell.soon')}`"
        :data-section="x.id"
      >
        <Icon
          :name="x.icon"
          :size="17"
        /><span class="min-w-0 flex-1">{{ x.label }}</span
        ><span
          class="rounded-full bg-soft px-1.75 py-0.25 text-11 font-semibold whitespace-nowrap text-ink-3"
          aria-hidden="true"
          >{{ t('shell.soon') }}</span
        >
      </span>
      <RouterLink
        v-else
        :to="x.to"
        :class="[
          ITEM,
          x.id === current
            ? 'bg-brand-soft font-bold text-brand max-[760px]:border-brand max-[760px]:bg-brand max-[760px]:text-on-brand'
            : 'font-medium text-ink hover:bg-hover max-[760px]:border-line max-[760px]:bg-card',
        ]"
        :aria-current="x.id === current ? 'page' : undefined"
        :data-section="x.id"
      >
        <Icon
          :name="x.icon"
          :size="17"
        /><span class="min-w-0 flex-1">{{ x.label }}</span>
      </RouterLink>
    </template>
  </nav>
</template>
